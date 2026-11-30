'use server';

import { cookies, headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { SESSION_COOKIE } from '@/lib/auth/token';
import { ValidationError } from '@/lib/errors';
import { t } from '@/lib/i18n';
import { runService, systemActor } from '@/lib/service/context';
import { localTime } from '@/lib/time';
import { errorState, formText, handleAction, type ActionState } from '@/server/actions';
import { requestIp, sessionToken, withService } from '@/server/context';
import { getDb } from '@/server/db';
import {
  changeOwnPassword,
  createUser,
  listRoles,
  login,
  logout,
  resetPassword,
  setUserActive,
  updateRolePermissions,
  updateUser,
} from '../index';

/** Cookie ohne Ablauf durch den Browser-Neustart: Sitzung bleibt bis zum Abmelden (D-020). */
const COOKIE_MAX_AGE_SECONDS = 400 * 24 * 3600;

export async function loginAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  let mustChange = false;
  try {
    const userAgent = (await headers()).get('user-agent');
    const result = runService(getDb(), { actor: systemActor('login'), ip: await requestIp() }, (ctx) =>
      login(ctx, { login: formText(formData, 'login'), password: formText(formData, 'password'), userAgent }),
    );
    if (!result.ok) {
      return {
        status: 'error',
        message: result.reason === 'locked' ? t('login.locked', { time: localTime(new Date(result.lockedUntil)) }) : t('login.invalid'),
        at: Date.now(),
      };
    }
    (await cookies()).set(SESSION_COOKIE, result.token, {
      httpOnly: true,
      sameSite: 'strict',
      path: '/',
      secure: false, // Betrieb über http://localhost bzw. im Hotel-LAN
      maxAge: COOKIE_MAX_AGE_SECONDS,
    });
    mustChange = result.mustChangePassword;
  } catch (error) {
    return errorState(error);
  }
  redirect(mustChange ? '/account' : '/');
}

export async function logoutAction(): Promise<void> {
  const token = await sessionToken();
  if (token) {
    runService(getDb(), { actor: systemActor('logout'), ip: await requestIp() }, (ctx) => logout(ctx, token));
  }
  (await cookies()).delete(SESSION_COOKIE);
  redirect('/login');
}

export async function createUserAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const state = await handleAction(
    () =>
      withService((ctx) =>
        createUser(ctx, {
          login: formText(formData, 'login'),
          displayName: formText(formData, 'displayName'),
          roleId: formText(formData, 'roleId'),
          password: formText(formData, 'password'),
        }),
      ),
    'users.created',
  );
  revalidatePath('/settings/users');
  return state;
}

export async function updateUserAction(userId: string, _prev: ActionState, formData: FormData): Promise<ActionState> {
  const state = await handleAction(
    () => withService((ctx) => updateUser(ctx, userId, { displayName: formText(formData, 'displayName'), roleId: formText(formData, 'roleId') })),
    'common.saved',
  );
  revalidatePath('/settings/users');
  return state;
}

export async function setUserActiveAction(userId: string, active: boolean, _prev: ActionState): Promise<ActionState> {
  const state = await handleAction(() => withService((ctx) => setUserActive(ctx, userId, active)), active ? 'users.activated' : 'users.deactivated');
  revalidatePath('/settings/users');
  return state;
}

export async function resetPasswordAction(userId: string, _prev: ActionState, formData: FormData): Promise<ActionState> {
  return handleAction(() => withService((ctx) => resetPassword(ctx, userId, formText(formData, 'password'))), 'users.passwordReset');
}

export async function changeOwnPasswordAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const newPassword = formText(formData, 'newPassword');
  const state = await handleAction(async () => {
    if (newPassword !== formText(formData, 'repeatPassword')) throw new ValidationError({ repeatPassword: 'errors.passwordMismatch' });
    const token = await sessionToken();
    await withService((ctx) => changeOwnPassword(ctx, { currentPassword: formText(formData, 'currentPassword'), newPassword, currentToken: token }));
  }, 'account.passwordChanged');
  revalidatePath('/', 'layout');
  return state;
}

/** Speichert die ganze Rechte-Matrix in einer Transaktion (alles oder nichts). */
export async function updateRolesAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const state = await handleAction(
    () =>
      withService((ctx) => {
        for (const role of listRoles(ctx)) {
          const granted = formData.getAll(`role:${role.id}`).filter((v): v is string => typeof v === 'string');
          updateRolePermissions(ctx, role.id, granted);
        }
      }),
    'roles.saved',
  );
  revalidatePath('/settings/roles');
  return state;
}
