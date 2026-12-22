const CONTROL_CHARS_RE = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g;

export const ALLOWED_ATTENDANCE_STATUSES = ['Presente', 'Tardanza', 'Ausente', 'Excusado'];
export const ALLOWED_ROUTINE_TYPES = ['reto', 'rutina'];
export const ALLOWED_TARGET_ROLES = ['profesor', 'estudiante', 'ambos'];
export const ALLOWED_EXERCISE_CATEGORIES = ['Cardio', 'Fuerza', 'Flexibilidad', 'Coordinación'];
export const ALLOWED_DIFFICULTIES = ['Básico', 'Intermedio', 'Avanzado'];

export function sanitizeText(value, maxLength) {
  if (typeof value !== 'string') return '';
  return value.replace(CONTROL_CHARS_RE, '').trim().slice(0, maxLength);
}

export function clampNumber(value, min, max, fallback) {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}

export function isSafeHttpUrl(url) {
  if (typeof url !== 'string') return false;
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export function validateClassPlan(input) {
  const title = sanitizeText(input.title, 120);
  const grade = sanitizeText(input.grade, 60);
  const date = sanitizeText(input.date, 30);
  const durationMin = clampNumber(input.durationMin, 1, 600, 45);
  const objectives = sanitizeText(input.objectives || '', 600);
  const activities = sanitizeText(input.activities || '', 1200);

  if (!title) return { valid: false, error: 'El título de la clase es obligatorio.' };
  if (!grade) return { valid: false, error: 'El curso o grado es obligatorio.' };
  if (!date) return { valid: false, error: 'La fecha es obligatoria.' };

  return {
    valid: true,
    data: { title, grade, date, durationMin, objectives, activities },
  };
}

export function validateExercise(input) {
  const name = sanitizeText(input.name, 100);
  const category = ALLOWED_EXERCISE_CATEGORIES.includes(input.category)
    ? input.category
    : 'Cardio';
  const difficulty = ALLOWED_DIFFICULTIES.includes(input.difficulty)
    ? input.difficulty
    : 'Básico';
  const durationSec = clampNumber(input.durationSec, 1, 3600, 45);
  const instructions = sanitizeText(input.instructions || '', 600);

  if (!name) return { valid: false, error: 'El nombre del ejercicio es obligatorio.' };

  return {
    valid: true,
    data: { name, category, durationSec, difficulty, instructions },
  };
}

export function validateAttendanceRecord(input) {
  const classTitle = sanitizeText(input.classTitle, 120);
  const studentName = sanitizeText(input.studentName, 100);
  const status = ALLOWED_ATTENDANCE_STATUSES.includes(input.status) ? input.status : 'Presente';
  const grade = clampNumber(input.grade, 0, 10, 0);
  const notes = sanitizeText(input.notes || '', 300);
  const date = sanitizeText(input.date, 30);

  if (!classTitle || !studentName) {
    return { valid: false, error: 'La clase y el nombre del estudiante son obligatorios.' };
  }
  if (!date) return { valid: false, error: 'La fecha es obligatoria.' };

  return {
    valid: true,
    data: { classTitle, studentName, status, grade, notes, date },
  };
}

export function validateRoutineChallenge(input) {
  const title = sanitizeText(input.title, 120);
  const type = ALLOWED_ROUTINE_TYPES.includes(input.type) ? input.type : 'reto';
  const targetRole = ALLOWED_TARGET_ROLES.includes(input.targetRole) ? input.targetRole : 'ambos';
  const exercisesList = sanitizeText(input.exercisesList || '', 800);
  const weeklyGoal = clampNumber(input.weeklyGoal, 1, 30, 3);

  if (!title) return { valid: false, error: 'El título del reto o rutina es obligatorio.' };

  return {
    valid: true,
    data: { title, type, targetRole, exercisesList, weeklyGoal },
  };
}
