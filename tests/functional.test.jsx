import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, act, waitFor } from '@testing-library/react';

const mockAddDoc = vi.fn(() => Promise.resolve({ id: 'new-doc-1' }));
const mockUpdateDoc = vi.fn(() => Promise.resolve());
const mockDeleteDoc = vi.fn(() => Promise.resolve());
const mockSignIn = vi.fn();
const mockSignOut = vi.fn();
let authCallback = null;
let mockCurrentUser = null;

vi.mock('firebase/auth', () => ({
  onAuthStateChanged: (_auth, cb) => {
    authCallback = cb;
    cb(mockCurrentUser);
    return () => {};
  },
}));

vi.mock('firebase/firestore', () => ({
  collection: (_db, name) => ({ name }),
  query: (col) => col,
  where: () => ({}),
  doc: (_db, col, id) => ({ col, id }),
  onSnapshot: (col, onNext) => {
    if (col.name === 'routines' && mockCurrentUser) {
      onNext({
        docs: [
          {
            id: 'rt-1',
            data: () => ({
              title: 'Reto Cardio Semanal',
              type: 'reto',
              targetRole: 'ambos',
              exercisesList: '30 jumping jacks',
              weeklyGoal: 3,
              completedCount: 1,
              ownerId: mockCurrentUser.uid,
            }),
          },
        ],
      });
    } else {
      onNext({ docs: [] });
    }
    return () => {};
  },
  addDoc: (...args) => mockAddDoc(...args),
  updateDoc: (...args) => mockUpdateDoc(...args),
  deleteDoc: (...args) => mockDeleteDoc(...args),
}));

vi.mock('../src/firebase', () => ({
  get auth() {
    return { currentUser: mockCurrentUser };
  },
  db: {},
  OperationType: {
    CREATE: 'create',
    UPDATE: 'update',
    DELETE: 'delete',
    LIST: 'list',
    GET: 'get',
    WRITE: 'write',
  },
  handleFirestoreError: vi.fn(),
  signInWithGoogle: (...args) => mockSignIn(...args),
  signOutUser: (...args) => mockSignOut(...args),
}));

import App, { formatSeconds } from '../src/App.jsx';

describe('Pruebas de funcionalidad — EduFísica', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.localStorage.clear();
    document.documentElement.removeAttribute('data-theme');
    mockCurrentUser = null;
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('formatea correctamente el temporizador en MM:SS', () => {
    expect(formatSeconds(45)).toBe('00:45');
    expect(formatSeconds(125)).toBe('02:05');
    expect(formatSeconds(-5)).toBe('00:00');
  });

  it('alterna entre modo Luz Diurna (light) y Luz Nocturna (dark) y persiste la preferencia', () => {
    render(<App />);
    expect(document.documentElement.getAttribute('data-theme')).toBe('light');

    const toggleBtn = screen.getByRole('button', { name: /activar modo nocturno/i });
    fireEvent.click(toggleBtn);
    expect(document.documentElement.getAttribute('data-theme')).toBe('dark');
    expect(window.localStorage.getItem('edufisica-theme')).toBe('dark');

    const toggleDayBtn = screen.getByRole('button', { name: /activar modo diurno/i });
    fireEvent.click(toggleDayBtn);
    expect(document.documentElement.getAttribute('data-theme')).toBe('light');
    expect(window.localStorage.getItem('edufisica-theme')).toBe('light');
  });

  it('cambia entre rol Profesor y rol Estudiante ocultando formularios exclusivos de profesor', () => {
    render(<App />);
    expect(screen.getByText('Planificar nueva clase')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Estudiante' }));
    expect(screen.getByText('Modo Estudiante')).toBeInTheDocument();
    expect(screen.queryByText('Planificar nueva clase')).not.toBeInTheDocument();
  });

  it('navega por las 4 secciones principales (Clases, Ejercicios, Asistencia, Retos)', () => {
    render(<App />);
    const navButtons = screen.getAllByRole('button', { name: 'Ejercicios' });
    fireEvent.click(navButtons[0]);
    expect(screen.getByLabelText('Temporizador de ejercicio')).toBeInTheDocument();

    fireEvent.click(screen.getAllByRole('button', { name: 'Asistencia' })[0]);
    expect(screen.getByText('Registrar asistencia y calificación')).toBeInTheDocument();

    fireEvent.click(screen.getAllByRole('button', { name: 'Retos' })[0]);
    expect(screen.getByText('Crear rutina o reto semanal')).toBeInTheDocument();
  });

  it('el temporizador de ejercicios cuenta hacia atrás, pausa y reinicia correctamente', () => {
    vi.useFakeTimers();
    render(<App />);
    fireEvent.click(screen.getAllByRole('button', { name: 'Ejercicios' })[0]);

    expect(screen.getByTestId('timer-display')).toHaveTextContent('00:45');

    fireEvent.click(screen.getByRole('button', { name: /^iniciar$/i }));
    act(() => {
      vi.advanceTimersByTime(3000);
    });
    expect(screen.getByTestId('timer-display')).toHaveTextContent('00:42');

    fireEvent.click(screen.getByRole('button', { name: /pausar/i }));
    act(() => {
      vi.advanceTimersByTime(2000);
    });
    expect(screen.getByTestId('timer-display')).toHaveTextContent('00:42');

    fireEvent.click(screen.getByRole('button', { name: /reiniciar/i }));
    expect(screen.getByTestId('timer-display')).toHaveTextContent('00:45');
  });

  it('guarda una nueva clase en Firestore cuando el usuario está autenticado', async () => {
    mockCurrentUser = { uid: 'teacher-123', displayName: 'Prof. Ana' };
    render(<App />);

    fireEvent.change(screen.getByLabelText('Título de la clase'), {
      target: { value: 'Circuito de velocidad' },
    });
    fireEvent.change(screen.getByLabelText('Curso / Grado'), {
      target: { value: '8° A' },
    });
    fireEvent.click(screen.getByRole('button', { name: /guardar clase/i }));

    await waitFor(() => {
      expect(mockAddDoc).toHaveBeenCalledTimes(1);
    });
    const savedPayload = mockAddDoc.mock.calls[0][1];
    expect(savedPayload.title).toBe('Circuito de velocidad');
    expect(savedPayload.grade).toBe('8° A');
    expect(savedPayload.ownerId).toBe('teacher-123');
    expect(savedPayload.isPublic).toBe(false);
  });

  it('incrementa el progreso de un reto semanal autenticado', async () => {
    mockCurrentUser = { uid: 'student-456', displayName: 'Carlos' };
    render(<App />);

    fireEvent.click(screen.getAllByRole('button', { name: 'Retos' })[0]);
    expect(screen.getByText('Reto Cardio Semanal')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /\+1 sesión/i }));
    await waitFor(() => {
      expect(mockUpdateDoc).toHaveBeenCalledTimes(1);
    });
    expect(mockUpdateDoc.mock.calls[0][1]).toEqual({ completedCount: 2 });
  });
});
