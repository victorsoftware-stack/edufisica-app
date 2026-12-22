import React, { useEffect, useState } from 'react';
import {
  Activity,
  Award,
  Calendar,
  CheckCircle2,
  ClipboardCheck,
  Dumbbell,
  LogIn,
  LogOut,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Trash2,
} from 'lucide-react';
import { onAuthStateChanged } from 'firebase/auth';
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  query,
  updateDoc,
  where,
} from 'firebase/firestore';
import {
  auth,
  db,
  handleFirestoreError,
  OperationType,
  signInWithGoogle,
  signOutUser,
} from './firebase';

const SAMPLE_EXERCISES = [
  {
    id: 'sample-1',
    name: 'Jumping Jacks (Polichinelas)',
    category: 'Cardio',
    durationSec: 45,
    difficulty: 'Básico',
    instructions: 'Salta abriendo piernas y brazos al mismo tiempo. Mantén ritmo constante.',
  },
  {
    id: 'sample-2',
    name: 'Plancha Abdominal',
    category: 'Fuerza',
    durationSec: 30,
    difficulty: 'Intermedio',
    instructions: 'Apoya antebrazos y puntas de los pies, espalda recta y abdomen firme.',
  },
  {
    id: 'sample-3',
    name: 'Estiramiento de Cuádriceps',
    category: 'Flexibilidad',
    durationSec: 30,
    difficulty: 'Básico',
    instructions: 'Lleva el talón hacia el glúteo manteniendo las rodillas juntas.',
  },
];

function formatSeconds(total) {
  const mins = Math.floor(total / 60);
  const secs = total % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export default function App() {
  const [user, setUser] = useState(null);
  const [role, setRole] = useState('profesor');
  const [tab, setTab] = useState('clases');
  const [errorMsg, setErrorMsg] = useState('');
  const [authFallbackUrl, setAuthFallbackUrl] = useState('');

  // Data states
  const [classes, setClasses] = useState([]);
  const [exercises, setExercises] = useState([]);
  const [attendance, setAttendance] = useState([]);
  const [routines, setRoutines] = useState([]);

  // Timer state
  const [activeExercise, setActiveExercise] = useState(SAMPLE_EXERCISES[0]);
  const [secondsLeft, setSecondsLeft] = useState(SAMPLE_EXERCISES[0].durationSec);
  const [timerRunning, setTimerRunning] = useState(false);

  // Forms
  const [classForm, setClassForm] = useState({
    title: '',
    grade: '6° Grado',
    date: new Date().toISOString().slice(0, 10),
    durationMin: 45,
    objectives: '',
    activities: '',
  });

  const [exerciseForm, setExerciseForm] = useState({
    name: '',
    category: 'Cardio',
    durationSec: 45,
    difficulty: 'Básico',
    instructions: '',
  });

  const [attendanceForm, setAttendanceForm] = useState({
    classTitle: '',
    studentName: '',
    status: 'Presente',
    grade: 10,
    notes: '',
    date: new Date().toISOString().slice(0, 10),
  });

  const [routineForm, setRoutineForm] = useState({
    title: '',
    type: 'reto',
    targetRole: 'ambos',
    exercisesList: '',
    weeklyGoal: 3,
  });

  useEffect(() => {
    const unsubAuth = onAuthStateChanged(auth, (currentUser) => {
      setUser(currentUser);
    });
    return () => unsubAuth();
  }, []);

  useEffect(() => {
    if (!user) {
      setClasses([]);
      setExercises([]);
      setAttendance([]);
      setRoutines([]);
      return;
    }

    const qClasses = query(collection(db, 'classes'), where('ownerId', '==', user.uid));
    const unsubClasses = onSnapshot(
      qClasses,
      (snap) => setClasses(snap.docs.map((d) => ({ id: d.id, ...d.data() }))),
      (err) => handleFirestoreError(err, OperationType.LIST, 'classes')
    );

    const qExercises = query(collection(db, 'exercises'), where('ownerId', '==', user.uid));
    const unsubExercises = onSnapshot(
      qExercises,
      (snap) => setExercises(snap.docs.map((d) => ({ id: d.id, ...d.data() }))),
      (err) => handleFirestoreError(err, OperationType.LIST, 'exercises')
    );

    const qAttendance = query(collection(db, 'attendance'), where('ownerId', '==', user.uid));
    const unsubAttendance = onSnapshot(
      qAttendance,
      (snap) => setAttendance(snap.docs.map((d) => ({ id: d.id, ...d.data() }))),
      (err) => handleFirestoreError(err, OperationType.LIST, 'attendance')
    );

    const qRoutines = query(collection(db, 'routines'), where('ownerId', '==', user.uid));
    const unsubRoutines = onSnapshot(
      qRoutines,
      (snap) => setRoutines(snap.docs.map((d) => ({ id: d.id, ...d.data() }))),
      (err) => handleFirestoreError(err, OperationType.LIST, 'routines')
    );

    return () => {
      unsubClasses();
      unsubExercises();
      unsubAttendance();
      unsubRoutines();
    };
  }, [user]);

  useEffect(() => {
    if (!timerRunning) return;
    if (secondsLeft <= 0) {
      setTimerRunning(false);
      return;
    }
    const id = setInterval(() => {
      setSecondsLeft((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(id);
  }, [timerRunning, secondsLeft]);

  async function ensureSignedIn() {
    if (auth.currentUser) return auth.currentUser;
    try {
      setErrorMsg('');
      const res = await signInWithGoogle();
      return res?.user || auth.currentUser;
    } catch (err) {
      const code = err?.code || '';
      if (
        code === 'auth/popup-blocked' ||
        code === 'auth/popup-closed-by-user' ||
        code === 'auth/cancelled-popup-request' ||
        code === 'auth/unauthorized-domain'
      ) {
        setAuthFallbackUrl(window.location.href);
      }
      setErrorMsg('Inicia sesión con Google para guardar tus datos.');
      return null;
    }
  }

  async function handleAddClass(e) {
    e.preventDefault();
    if (!classForm.title.trim()) return;
    const current = await ensureSignedIn();
    if (!current) return;
    try {
      await addDoc(collection(db, 'classes'), {
        ...classForm,
        durationMin: Number(classForm.durationMin) || 45,
        ownerId: current.uid,
        ownerName: current.displayName || 'Profesor',
        isPublic: false,
        createdAt: new Date().toISOString(),
      });
      setClassForm({ ...classForm, title: '', objectives: '', activities: '' });
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'classes');
    }
  }

  async function handleAddExercise(e) {
    e.preventDefault();
    if (!exerciseForm.name.trim()) return;
    const current = await ensureSignedIn();
    if (!current) return;
    try {
      await addDoc(collection(db, 'exercises'), {
        ...exerciseForm,
        durationSec: Number(exerciseForm.durationSec) || 30,
        ownerId: current.uid,
        isPublic: false,
        createdAt: new Date().toISOString(),
      });
      setExerciseForm({ ...exerciseForm, name: '', instructions: '' });
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'exercises');
    }
  }

  async function handleAddAttendance(e) {
    e.preventDefault();
    if (!attendanceForm.studentName.trim() || !attendanceForm.classTitle.trim()) return;
    const current = await ensureSignedIn();
    if (!current) return;
    try {
      await addDoc(collection(db, 'attendance'), {
        ...attendanceForm,
        grade: Number(attendanceForm.grade) || 0,
        ownerId: current.uid,
        createdAt: new Date().toISOString(),
      });
      setAttendanceForm({ ...attendanceForm, studentName: '', notes: '' });
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'attendance');
    }
  }

  async function handleAddRoutine(e) {
    e.preventDefault();
    if (!routineForm.title.trim()) return;
    const current = await ensureSignedIn();
    if (!current) return;
    try {
      await addDoc(collection(db, 'routines'), {
        ...routineForm,
        weeklyGoal: Number(routineForm.weeklyGoal) || 3,
        completedCount: 0,
        ownerId: current.uid,
        isPublic: false,
        createdAt: new Date().toISOString(),
      });
      setRoutineForm({ ...routineForm, title: '', exercisesList: '' });
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'routines');
    }
  }

  async function handleIncrementRoutine(item) {
    const current = await ensureSignedIn();
    if (!current) return;
    try {
      await updateDoc(doc(db, 'routines', item.id), {
        completedCount: Math.min((item.completedCount || 0) + 1, item.weeklyGoal || 10),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `routines/${item.id}`);
    }
  }

  async function handleDelete(colName, id) {
    try {
      await deleteDoc(doc(db, colName, id));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `${colName}/${id}`);
    }
  }

  function selectExerciseForTimer(ex) {
    setTimerRunning(false);
    setActiveExercise(ex);
    setSecondsLeft(ex.durationSec || 30);
  }

  const allExercises = [...SAMPLE_EXERCISES, ...exercises];

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="brand">
          <div className="brand-icon">
            <Activity size={20} />
          </div>
          <div>
            <h1>EduFísica</h1>
            <p>{role === 'profesor' ? 'Modo Profesor' : 'Modo Estudiante'}</p>
          </div>
        </div>

        <div className="topbar-actions">
          <div className="role-switch" role="group" aria-label="Seleccionar rol">
            <button
              type="button"
              className={`role-btn ${role === 'profesor' ? 'active' : ''}`}
              onClick={() => setRole('profesor')}
            >
              Profesor
            </button>
            <button
              type="button"
              className={`role-btn ${role === 'estudiante' ? 'active' : ''}`}
              onClick={() => setRole('estudiante')}
            >
              Estudiante
            </button>
          </div>

          {user ? (
            <button type="button" className="btn" onClick={signOutUser}>
              <LogOut size={16} />
              Salir
            </button>
          ) : (
            <button type="button" className="btn btn-primary" onClick={ensureSignedIn}>
              <LogIn size={16} />
              Entrar con Google
            </button>
          )}
        </div>
      </header>

      <main className="main-content">
        {errorMsg && (
          <div className="alert-banner" role="alert">
            {errorMsg}{' '}
            {authFallbackUrl && (
              <a href={authFallbackUrl} target="_blank" rel="noopener noreferrer">
                Abrir en el navegador para iniciar sesión
              </a>
            )}
          </div>
        )}

        {tab === 'clases' && (
          <>
            {role === 'profesor' && (
              <section className="card">
                <div className="card-header">
                  <h2 className="card-title">Planificar nueva clase</h2>
                  <span className="badge">Planificador</span>
                </div>
                <form className="form-grid" onSubmit={handleAddClass}>
                  <div className="form-grid two-col">
                    <div className="field">
                      <label>Título de la clase</label>
                      <input
                        value={classForm.title}
                        onChange={(e) => setClassForm({ ...classForm, title: e.target.value })}
                        placeholder="Ej. Resistencia aeróbica y coordinación"
                        required
                      />
                    </div>
                    <div className="field">
                      <label>Curso / Grado</label>
                      <input
                        value={classForm.grade}
                        onChange={(e) => setClassForm({ ...classForm, grade: e.target.value })}
                        placeholder="Ej. 7° B"
                        required
                      />
                    </div>
                  </div>
                  <div className="form-grid two-col">
                    <div className="field">
                      <label>Fecha</label>
                      <input
                        type="date"
                        value={classForm.date}
                        onChange={(e) => setClassForm({ ...classForm, date: e.target.value })}
                        required
                      />
                    </div>
                    <div className="field">
                      <label>Duración (minutos)</label>
                      <input
                        type="number"
                        min="10"
                        max="180"
                        value={classForm.durationMin}
                        onChange={(e) =>
                          setClassForm({ ...classForm, durationMin: e.target.value })
                        }
                        required
                      />
                    </div>
                  </div>
                  <div className="field">
                    <label>Objetivos</label>
                    <input
                      value={classForm.objectives}
                      onChange={(e) => setClassForm({ ...classForm, objectives: e.target.value })}
                      placeholder="Mejorar coordinación motriz y trabajo en equipo"
                    />
                  </div>
                  <div className="field">
                    <label>Actividades</label>
                    <textarea
                      rows="2"
                      value={classForm.activities}
                      onChange={(e) => setClassForm({ ...classForm, activities: e.target.value })}
                      placeholder="Calentamiento (10 min), circuito de conos (20 min), estiramiento (10 min)"
                    />
                  </div>
                  <button type="submit" className="btn btn-primary">
                    <Plus size={16} /> Guardar clase
                  </button>
                </form>
              </section>
            )}

            <section className="list-stack">
              {classes.length === 0 ? (
                <div className="card">
                  <p className="muted">
                    {user
                      ? 'Aún no tienes clases guardadas. Crea tu primera clase arriba.'
                      : 'Inicia sesión con Google o guarda una clase para ver tu planificador.'}
                  </p>
                </div>
              ) : (
                classes.map((c) => (
                  <article className="card" key={c.id}>
                    <div className="card-header">
                      <div>
                        <h3 className="card-title">{c.title}</h3>
                        <p className="muted">
                          {c.grade} · {c.date} · {c.durationMin} min
                        </p>
                      </div>
                      {role === 'profesor' && (
                        <button
                          type="button"
                          className="btn btn-danger"
                          onClick={() => handleDelete('classes', c.id)}
                          aria-label="Eliminar clase"
                        >
                          <Trash2 size={15} />
                        </button>
                      )}
                    </div>
                    {c.objectives && <p className="muted">Objetivo: {c.objectives}</p>}
                    {c.activities && <p>{c.activities}</p>}
                  </article>
                ))
              )}
            </section>
          </>
        )}

        {tab === 'ejercicios' && (
          <>
            <section className="timer-box">
              <span className="badge badge-accent">{activeExercise.category}</span>
              <h2 className="card-title" style={{ color: 'white', fontSize: '1.15rem' }}>
                {activeExercise.name}
              </h2>
              <div className="timer-digits">{formatSeconds(secondsLeft)}</div>
              <p style={{ margin: 0, fontSize: '0.85rem', opacity: 0.9 }}>
                {activeExercise.instructions}
              </p>
              <div className="timer-controls">
                <button
                  type="button"
                  className="btn btn-accent"
                  onClick={() => setTimerRunning((r) => !r)}
                >
                  {timerRunning ? <Pause size={16} /> : <Play size={16} />}
                  {timerRunning ? 'Pausar' : 'Iniciar'}
                </button>
                <button
                  type="button"
                  className="btn"
                  onClick={() => {
                    setTimerRunning(false);
                    setSecondsLeft(activeExercise.durationSec || 30);
                  }}
                >
                  <RotateCcw size={16} /> Reiniciar
                </button>
              </div>
            </section>

            {role === 'profesor' && (
              <section className="card">
                <div className="card-header">
                  <h2 className="card-title">Agregar ejercicio a la biblioteca</h2>
                </div>
                <form className="form-grid" onSubmit={handleAddExercise}>
                  <div className="form-grid two-col">
                    <div className="field">
                      <label>Nombre</label>
                      <input
                        value={exerciseForm.name}
                        onChange={(e) => setExerciseForm({ ...exerciseForm, name: e.target.value })}
                        placeholder="Ej. Sentadillas con salto"
                        required
                      />
                    </div>
                    <div className="field">
                      <label>Categoría</label>
                      <select
                        value={exerciseForm.category}
                        onChange={(e) =>
                          setExerciseForm({ ...exerciseForm, category: e.target.value })
                        }
                      >
                        <option value="Cardio">Cardio</option>
                        <option value="Fuerza">Fuerza</option>
                        <option value="Flexibilidad">Flexibilidad</option>
                        <option value="Coordinación">Coordinación</option>
                      </select>
                    </div>
                  </div>
                  <div className="form-grid two-col">
                    <div className="field">
                      <label>Duración (segundos)</label>
                      <input
                        type="number"
                        min="10"
                        max="600"
                        value={exerciseForm.durationSec}
                        onChange={(e) =>
                          setExerciseForm({ ...exerciseForm, durationSec: e.target.value })
                        }
                        required
                      />
                    </div>
                    <div className="field">
                      <label>Dificultad</label>
                      <select
                        value={exerciseForm.difficulty}
                        onChange={(e) =>
                          setExerciseForm({ ...exerciseForm, difficulty: e.target.value })
                        }
                      >
                        <option value="Básico">Básico</option>
                        <option value="Intermedio">Intermedio</option>
                        <option value="Avanzado">Avanzado</option>
                      </select>
                    </div>
                  </div>
                  <div className="field">
                    <label>Instrucciones</label>
                    <input
                      value={exerciseForm.instructions}
                      onChange={(e) =>
                        setExerciseForm({ ...exerciseForm, instructions: e.target.value })
                      }
                      placeholder="Postura, respiración y ritmo recomendado"
                    />
                  </div>
                  <button type="submit" className="btn btn-primary">
                    <Plus size={16} /> Guardar ejercicio
                  </button>
                </form>
              </section>
            )}

            <section className="list-stack">
              {allExercises.map((ex) => (
                <article className="card" key={ex.id}>
                  <div className="card-header">
                    <div>
                      <h3 className="card-title">{ex.name}</h3>
                      <p className="muted">
                        {ex.category} · {ex.durationSec}s · {ex.difficulty}
                      </p>
                    </div>
                    <div style={{ display: 'flex', gap: '6px' }}>
                      <button
                        type="button"
                        className="btn btn-primary"
                        onClick={() => selectExerciseForTimer(ex)}
                      >
                        <Play size={15} /> Usar
                      </button>
                      {!String(ex.id).startsWith('sample-') && role === 'profesor' && (
                        <button
                          type="button"
                          className="btn btn-danger"
                          onClick={() => handleDelete('exercises', ex.id)}
                          aria-label="Eliminar ejercicio"
                        >
                          <Trash2 size={15} />
                        </button>
                      )}
                    </div>
                  </div>
                  {ex.instructions && <p className="muted">{ex.instructions}</p>}
                </article>
              ))}
            </section>
          </>
        )}

        {tab === 'asistencia' && (
          <>
            {role === 'profesor' && (
              <section className="card">
                <div className="card-header">
                  <h2 className="card-title">Registrar asistencia y calificación</h2>
                </div>
                <form className="form-grid" onSubmit={handleAddAttendance}>
                  <div className="form-grid two-col">
                    <div className="field">
                      <label>Clase</label>
                      <input
                        value={attendanceForm.classTitle}
                        onChange={(e) =>
                          setAttendanceForm({ ...attendanceForm, classTitle: e.target.value })
                        }
                        placeholder="Ej. Circuito 7° B"
                        required
                      />
                    </div>
                    <div className="field">
                      <label>Estudiante</label>
                      <input
                        value={attendanceForm.studentName}
                        onChange={(e) =>
                          setAttendanceForm({ ...attendanceForm, studentName: e.target.value })
                        }
                        placeholder="Nombre completo"
                        required
                      />
                    </div>
                  </div>
                  <div className="form-grid two-col">
                    <div className="field">
                      <label>Estado</label>
                      <select
                        value={attendanceForm.status}
                        onChange={(e) =>
                          setAttendanceForm({ ...attendanceForm, status: e.target.value })
                        }
                      >
                        <option value="Presente">Presente</option>
                        <option value="Tardanza">Tardanza</option>
                        <option value="Ausente">Ausente</option>
                        <option value="Excusado">Excusado</option>
                      </select>
                    </div>
                    <div className="field">
                      <label>Calificación (0 - 10)</label>
                      <input
                        type="number"
                        min="0"
                        max="10"
                        step="0.5"
                        value={attendanceForm.grade}
                        onChange={(e) =>
                          setAttendanceForm({ ...attendanceForm, grade: e.target.value })
                        }
                        required
                      />
                    </div>
                  </div>
                  <div className="field">
                    <label>Observaciones</label>
                    <input
                      value={attendanceForm.notes}
                      onChange={(e) =>
                        setAttendanceForm({ ...attendanceForm, notes: e.target.value })
                      }
                      placeholder="Participación activa, buen desempeño"
                    />
                  </div>
                  <button type="submit" className="btn btn-primary">
                    <Plus size={16} /> Guardar registro
                  </button>
                </form>
              </section>
            )}

            <section className="list-stack">
              {attendance.length === 0 ? (
                <div className="card">
                  <p className="muted">
                    {user
                      ? 'No hay registros de asistencia todavía.'
                      : 'Inicia sesión con Google para consultar o registrar asistencia y notas.'}
                  </p>
                </div>
              ) : (
                attendance.map((rec) => (
                  <article className="card" key={rec.id}>
                    <div className="card-header">
                      <div>
                        <h3 className="card-title">{rec.studentName}</h3>
                        <p className="muted">
                          {rec.classTitle} · {rec.date}
                        </p>
                      </div>
                      <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                        <span className="badge">{rec.status}</span>
                        <span className="badge badge-accent">Nota: {rec.grade}</span>
                        {role === 'profesor' && (
                          <button
                            type="button"
                            className="btn btn-danger"
                            onClick={() => handleDelete('attendance', rec.id)}
                            aria-label="Eliminar registro"
                          >
                            <Trash2 size={15} />
                          </button>
                        )}
                      </div>
                    </div>
                    {rec.notes && <p className="muted">{rec.notes}</p>}
                  </article>
                ))
              )}
            </section>
          </>
        )}

        {tab === 'rutinas' && (
          <>
            <section className="card">
              <div className="card-header">
                <h2 className="card-title">Crear rutina o reto semanal</h2>
              </div>
              <form className="form-grid" onSubmit={handleAddRoutine}>
                <div className="form-grid two-col">
                  <div className="field">
                    <label>Título</label>
                    <input
                      value={routineForm.title}
                      onChange={(e) => setRoutineForm({ ...routineForm, title: e.target.value })}
                      placeholder="Ej. Reto 3x por semana de cardio"
                      required
                    />
                  </div>
                  <div className="field">
                    <label>Tipo</label>
                    <select
                      value={routineForm.type}
                      onChange={(e) => setRoutineForm({ ...routineForm, type: e.target.value })}
                    >
                      <option value="reto">Reto semanal</option>
                      <option value="rutina">Rutina personalizada</option>
                    </select>
                  </div>
                </div>
                <div className="form-grid two-col">
                  <div className="field">
                    <label>Meta semanal (sesiones)</label>
                    <input
                      type="number"
                      min="1"
                      max="14"
                      value={routineForm.weeklyGoal}
                      onChange={(e) =>
                        setRoutineForm({ ...routineForm, weeklyGoal: e.target.value })
                      }
                      required
                    />
                  </div>
                  <div className="field">
                    <label>Dirigido a</label>
                    <select
                      value={routineForm.targetRole}
                      onChange={(e) =>
                        setRoutineForm({ ...routineForm, targetRole: e.target.value })
                      }
                    >
                      <option value="ambos">Profesores y Estudiantes</option>
                      <option value="estudiante">Estudiantes</option>
                      <option value="profesor">Profesores</option>
                    </select>
                  </div>
                </div>
                <div className="field">
                  <label>Ejercicios incluidos</label>
                  <input
                    value={routineForm.exercisesList}
                    onChange={(e) =>
                      setRoutineForm({ ...routineForm, exercisesList: e.target.value })
                    }
                    placeholder="20 jumping jacks, 30s plancha, 15 sentadillas"
                  />
                </div>
                <button type="submit" className="btn btn-primary">
                  <Plus size={16} /> Guardar rutina / reto
                </button>
              </form>
            </section>

            <section className="list-stack">
              {routines.length === 0 ? (
                <div className="card">
                  <p className="muted">
                    {user
                      ? 'Aún no tienes rutinas o retos creados.'
                      : 'Inicia sesión con Google para guardar y seguir tus retos semanales.'}
                  </p>
                </div>
              ) : (
                routines.map((rt) => {
                  const pct = Math.min(
                    100,
                    Math.round(((rt.completedCount || 0) / (rt.weeklyGoal || 1)) * 100)
                  );
                  return (
                    <article className="card" key={rt.id}>
                      <div className="card-header">
                        <div>
                          <h3 className="card-title">{rt.title}</h3>
                          <p className="muted">
                            {rt.type === 'reto' ? 'Reto semanal' : 'Rutina'} · Meta:{' '}
                            {rt.completedCount || 0}/{rt.weeklyGoal} sesiones
                          </p>
                        </div>
                        <div style={{ display: 'flex', gap: '6px' }}>
                          <button
                            type="button"
                            className="btn btn-primary"
                            onClick={() => handleIncrementRoutine(rt)}
                          >
                            <CheckCircle2 size={15} /> +1 Sesión
                          </button>
                          <button
                            type="button"
                            className="btn btn-danger"
                            onClick={() => handleDelete('routines', rt.id)}
                            aria-label="Eliminar rutina"
                          >
                            <Trash2 size={15} />
                          </button>
                        </div>
                      </div>
                      {rt.exercisesList && <p className="muted">{rt.exercisesList}</p>}
                      <div className="progress-bar">
                        <div className="progress-fill" style={{ width: `${pct}%` }} />
                      </div>
                    </article>
                  );
                })
              )}
            </section>
          </>
        )}
      </main>

      <nav className="bottom-nav" aria-label="Navegación principal">
        <button
          type="button"
          className={`nav-item ${tab === 'clases' ? 'active' : ''}`}
          onClick={() => setTab('clases')}
        >
          <Calendar size={20} />
          Clases
        </button>
        <button
          type="button"
          className={`nav-item ${tab === 'ejercicios' ? 'active' : ''}`}
          onClick={() => setTab('ejercicios')}
        >
          <Dumbbell size={20} />
          Ejercicios
        </button>
        <button
          type="button"
          className={`nav-item ${tab === 'asistencia' ? 'active' : ''}`}
          onClick={() => setTab('asistencia')}
        >
          <ClipboardCheck size={20} />
          Asistencia
        </button>
        <button
          type="button"
          className={`nav-item ${tab === 'rutinas' ? 'active' : ''}`}
          onClick={() => setTab('rutinas')}
        >
          <Award size={20} />
          Retos
        </button>
      </nav>
    </div>
  );
}
