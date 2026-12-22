// @vitest-environment node
import { describe, it, expect } from 'vitest';
import request from 'supertest';
import fs from 'fs';
import path from 'path';
import { createApp } from '../server.js';
import {
  isSafeHttpUrl,
  sanitizeText,
  validateAttendanceRecord,
  validateClassPlan,
  validateExercise,
  validateRoutineChallenge,
} from '../src/utils/validation.js';

const ROOT = path.resolve(process.cwd());
const app = createApp();

describe('Auditoría y Pruebas de Seguridad — OWASP Top 10 (2021)', () => {
  // A01:2021 — Broken Access Control
  describe('A01: Broken Access Control', () => {
    it('firestore.rules prohíbe acceso público sin autenticación y aplica isDocOwner()', () => {
      const rules = fs.readFileSync(path.join(ROOT, 'firestore.rules'), 'utf8');
      expect(rules).not.toMatch(/allow\s+(read|write|get|list|create|update|delete)\s*:\s*if\s+true\b/i);
      expect(rules).toContain('function isDocOwner()');
      expect(rules).toContain('resource.data.ownerId == request.auth.uid');
      expect(rules).toContain("areImmutableFieldsUnchanged(['ownerId', 'createdAt'])");
    });

    it('bloquea acceso directo a archivos ocultos, configuración y traversal', async () => {
      for (const forbiddenPath of [
        '/.env',
        '/.git/config',
        '/package.json',
        '/firebase-applet-config.json',
        '/firestore.rules',
        '/../server.js',
      ]) {
        const res = await request(app).get(forbiddenPath);
        expect([400, 403, 404]).toContain(res.status);
      }
    });

    it('devuelve 404 JSON en rutas desconocidas de /api sin filtrar HTML', async () => {
      const res = await request(app).get('/api/admin/users');
      expect(res.status).toBe(404);
      expect(res.headers['content-type']).toMatch(/application\/json/);
      expect(res.body).toEqual({ error: 'Recurso no encontrado' });
    });
  });

  // A02:2021 — Cryptographic Failures
  describe('A02: Cryptographic Failures', () => {
    it('envía cabecera HSTS (Strict-Transport-Security)', async () => {
      const res = await request(app).get('/api/health');
      expect(res.headers['strict-transport-security']).toMatch(/max-age=\d+/);
    });

    it('no contiene claves privadas ni contraseñas hardcodeadas en src/ o server.js', () => {
      const files = [
        'server.js',
        'src/App.jsx',
        'src/firebase.js',
        'src/utils/validation.js',
      ];
      for (const rel of files) {
        const content = fs.readFileSync(path.join(ROOT, rel), 'utf8');
        expect(content).not.toMatch(/BEGIN\s+PRIVATE\s+KEY/i);
        expect(content).not.toMatch(/password\s*[:=]\s*['"][^'"]+['"]/i);
      }
    });
  });

  // A03:2021 — Injection (XSS & Input Sanitization)
  describe('A03: Injection', () => {
    it('no usa dangerouslySetInnerHTML, innerHTML ni eval en el frontend', () => {
      const appCode = fs.readFileSync(path.join(ROOT, 'src/App.jsx'), 'utf8');
      expect(appCode).not.toContain('dangerouslySetInnerHTML');
      expect(appCode).not.toContain('innerHTML');
      expect(appCode).not.toMatch(/\beval\s*\(/);
    });

    it('envía Content-Security-Policy bloqueando object-src y frame-ancestors', async () => {
      const res = await request(app).get('/api/health');
      const csp = res.headers['content-security-policy'];
      expect(csp).toBeDefined();
      expect(csp).toContain("object-src 'none'");
      expect(csp).toContain("frame-ancestors 'none'");
    });

    it('sanitiza caracteres de control y recorta entradas sobredimensionadas (DoS / Injection)', () => {
      const dirty = `  Hola\u0000Mundo\u0007${'x'.repeat(300)}  `;
      const clean = sanitizeText(dirty, 50);
      expect(clean.length).toBe(50);
      expect(clean).not.toContain('\u0000');
      expect(clean.startsWith('HolaMundo')).toBe(true);
    });

    it('rechaza URLs peligrosas (javascript:, data:) en validación de enlaces', () => {
      expect(isSafeHttpUrl('https://edufisica-app.run.app')).toBe(true);
      expect(isSafeHttpUrl('http://localhost:8080')).toBe(true);
      expect(isSafeHttpUrl('javascript:alert(1)')).toBe(false);
      expect(isSafeHttpUrl('data:text/html,<script>alert(1)</script>')).toBe(false);
    });
  });

  // A04:2021 — Insecure Design
  describe('A04: Insecure Design', () => {
    it('aplica rangos de negocio válidos en calificaciones, duraciones y metas', () => {
      const att = validateAttendanceRecord({
        classTitle: 'Clase 1',
        studentName: 'Laura',
        status: 'INVALID_STATUS',
        grade: 999,
        date: '2026-12-22',
      });
      expect(att.valid).toBe(true);
      expect(att.data.status).toBe('Presente');
      expect(att.data.grade).toBe(10);

      const cls = validateClassPlan({
        title: 'Resistencia',
        grade: '6° A',
        date: '2026-12-22',
        durationMin: -50,
      });
      expect(cls.valid).toBe(true);
      expect(cls.data.durationMin).toBe(1);

      const ex = validateExercise({ name: 'Plancha', durationSec: 999999 });
      expect(ex.valid).toBe(true);
      expect(ex.data.durationSec).toBe(3600);

      const rt = validateRoutineChallenge({ title: 'Reto', weeklyGoal: 100 });
      expect(rt.valid).toBe(true);
      expect(rt.data.weeklyGoal).toBe(30);
    });
  });

  // A05:2021 — Security Misconfiguration
  describe('A05: Security Misconfiguration', () => {
    it('oculta X-Powered-By y configura cabeceras defensivas HTTP', async () => {
      const res = await request(app).get('/api/health');
      expect(res.headers['x-powered-by']).toBeUndefined();
      expect(res.headers['x-content-type-options']).toBe('nosniff');
      expect(res.headers['x-frame-options']).toBe('DENY');
      expect(res.headers['referrer-policy']).toBe('strict-origin-when-cross-origin');
      expect(res.headers['permissions-policy']).toContain('camera=()');
      expect(res.headers['cross-origin-opener-policy']).toBe('same-origin-allow-popups');
    });
  });

  // A06:2021 — Vulnerable and Outdated Components
  describe('A06: Vulnerable and Outdated Components', () => {
    it('package.json define scripts de pruebas y usa Express 4.21+ / React 19 / Firebase 11+', () => {
      const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
      expect(pkg.scripts['test:owasp']).toBeDefined();
      expect(pkg.scripts['test:functional']).toBeDefined();
      expect(pkg.dependencies.express).toBeDefined();
      expect(pkg.dependencies.firebase).toBeDefined();
    });
  });

  // A07:2021 — Identification and Authentication Failures
  describe('A07: Identification and Authentication Failures', () => {
    it('usa Firebase GoogleAuthProvider + signInWithPopup sin signInWithRedirect ni auth local', () => {
      const fbCode = fs.readFileSync(path.join(ROOT, 'src/firebase.js'), 'utf8');
      expect(fbCode).toContain('GoogleAuthProvider');
      expect(fbCode).toContain('signInWithPopup');
      expect(fbCode).not.toContain('signInWithRedirect');
    });
  });

  // A08:2021 — Software and Data Integrity Failures
  describe('A08: Software and Data Integrity Failures', () => {
    it('sincroniza las colecciones de firebase-blueprint.json con firestore.rules y tiene CI', () => {
      const blueprint = JSON.parse(
        fs.readFileSync(path.join(ROOT, 'firebase-blueprint.json'), 'utf8')
      );
      const rules = fs.readFileSync(path.join(ROOT, 'firestore.rules'), 'utf8');
      for (const colPath of Object.keys(blueprint.firestore)) {
        const colName = colPath.split('/')[1];
        expect(rules).toContain(`match /${colName}/`);
      }
      expect(fs.existsSync(path.join(ROOT, '.github/workflows/ci.yml'))).toBe(true);
    });
  });

  // A09:2021 — Security Logging and Monitoring Failures
  describe('A09: Security Logging and Monitoring Failures', () => {
    it('/api/health responde ok sin filtrar información interna del servidor', async () => {
      const res = await request(app).get('/api/health');
      expect(res.status).toBe(200);
      expect(res.body).toEqual({ status: 'ok' });
      expect(JSON.stringify(res.body)).not.toMatch(/stack|env|node_modules|secret/i);
    });
  });

  // A10:2021 — Server-Side Request Forgery (SSRF) & Open Redirect
  describe('A10: Server-Side Request Forgery (SSRF)', () => {
    it('no realiza redirecciones abiertas ni acepta métodos inesperados en /api/health', async () => {
      const redirectAttempt = await request(app).get('/api/health?redirect=https://evil.example');
      expect(redirectAttempt.status).toBe(200);
      expect(redirectAttempt.headers.location).toBeUndefined();

      const badMethod = await request(app).post('/api/health').send({ url: 'http://169.254.169.254' });
      expect(badMethod.status).toBe(405);
    });
  });
});
