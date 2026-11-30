/** Öffentliche Schnittstelle des Moduls users (Benutzer, Rollen, Anmeldung, Audit-Ansicht). */
export {
  authenticate,
  login,
  logout,
  listUsers,
  getUser,
  createUser,
  updateUser,
  setUserActive,
  resetPassword,
  changeOwnPassword,
  listRoles,
  updateRolePermissions,
  listAuditEntries,
  auditFilterOptions,
  normalizeLogin,
  userDisplayNames,
  LOGIN_MAX_FAILURES,
  LOGIN_LOCK_MS,
  type LoginResult,
  type UserView,
  type RoleView,
  type CreateUserInput,
  type AuditEntryView,
  type AuditFilterOptions,
} from './service';
export { seedRoles, seedTestUsers, createInitialAdmin, roleIdByKey, TEST_USERS, TEST_PASSWORD } from './seed';
export { USERS_PERMISSIONS } from './permissions';
export { USERS_EVENTS } from './events';
