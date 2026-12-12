#!/usr/bin/env node
'use strict';
/*
 * SYNTH.HEALTH — Watchdog over the SYNTH.UNIVERSE services (standalone).
 * Uses src/synth-kit.js. Pure Node, no dependencies.
 *
 * Principle: A list of checks [{name,url}] is checked via HTTP GET (short timeout);
 * per check {name,url,ok,status,latencyMs,ts}. The latest results + a small
 * history are kept. The optional alert (am broadcast) is DEFAULT OFF and
 * only via argv-spawn (no shell, no free-form command field).
 *
 * Mutating endpoints are token + origin protected (enforced by the kit).
 */
const http = require('http');
const https = require('https');
const { spawn } = require('child_process');
const path = require('path');
const kit = require('./synth-kit');

const app = kit.create({ slug: 'health', name: 'SYNTH.HEALTH', version: '0.1.0', defaultPort: 4914, webDir: path.join(__dirname, '..', 'web') });

// Sensible default checks = health URLs of the Universe apps (editable).
const DEFAULT_CHECKS = [
  { name: 'control', url: 'http://127.0.0.1:4900/api/v1/health' },
  { name: 'gemini-gateway', url: 'http://127.0.0.1:4911/api/v1/health' },
  { name: 'backup', url: 'http://127.0.0.1:4910/api/v1/health' }
];
const DEFAULT_ACTION = 'de.synth.claude.WATCHDOG';

function normCheck(x) {
  if (!x || typeof x !== 'object') return null;
  const name = String(x.name == null ? '' : x.name).trim();
  const url = String(x.url == null ? '' : x.url).trim();
  if (!name || !url) return null;
  try { const u = new URL(url); if (u.protocol !== 'http:' && u.protocol !== 'https:') return null; } catch (e) { return null; }
  return { name: name.slice(0, 64), url: url.slice(0, 300) };
}
function normChecks(arr) { return (Array.isArray(arr) ? arr : []).map(normCheck).filter(Boolean).slice(0, 100); }
function validAction(a) { return typeof a === 'string' && /^[A-Za-z0-9_.]{1,100}$/.test(a); }

function cfg() {
  const c = app.loadConfig() || {};
  return {
    checks: Array.isArray(c.checks) ? normChecks(c.checks) : DEFAULT_CHECKS.slice(),
    timeoutMs: Math.min(30000, Math.max(200, Number(c.timeoutMs) || 2000)),
    historyLimit: Math.min(1000, Math.max(5, Number(c.historyLimit) || 50)),
    intervalSec: Math.max(0, Number(c.intervalSec) || 0), // 0 = no auto-run (restart to apply)
    alert: (c.alert && typeof c.alert === 'object')
      ? { enabled: !!c.alert.enabled, action: validAction(c.alert.action) ? c.alert.action : DEFAULT_ACTION }
      : { enabled: false, action: DEFAULT_ACTION }
  };
}

// ---- Runtime state (in memory only) ----
const state = { lastRun: '', lastResults: [], history: [], lastAlert: null, running: false };

// A single HTTP GET check with a hard timeout; never throws.
function runCheck(check, timeoutMs) {
  return new Promise(resolve => {
    const started = Date.now();
    const ts = new Date().toISOString();
    let settled = false;
    const done = (ok, status) => { if (settled) return; settled = true; resolve({ name: check.name, url: check.url, ok: !!ok, status: status || 0, latencyMs: Date.now() - started, ts }); };
    let u; try { u = new URL(check.url); } catch (e) { return done(false, 0); }
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return done(false, 0);
    const mod = u.protocol === 'https:' ? https : http;
    let req;
    try {
      req = mod.get({
        hostname: u.hostname,
        port: u.port || (u.protocol === 'https:' ? 443 : 80),
        path: (u.pathname || '/') + (u.search || ''),
        timeout: timeoutMs,
        headers: { 'user-agent': 'synth-health', 'accept': 'application/json,*/*' }
      }, res => {
        const status = res.statusCode || 0;
        res.resume(); // discard body (only the status counts)
        res.on('end', () => done(status >= 200 && status < 400, status));
        res.on('error', () => done(status >= 200 && status < 400, status));
      });
    } catch (e) { return done(false, 0); }
    req.on('timeout', () => { try { req.destroy(); } catch (e) {} done(false, 0); });
    req.on('error', () => done(false, 0));
  });
}

async function runAll() {
  if (state.running) return state.lastResults;
  state.running = true;
  try {
    const c = cfg();
    const results = await Promise.all(c.checks.map(ch => runCheck(ch, c.timeoutMs)));
    state.lastResults = results;
    state.lastRun = new Date().toISOString();
    const fail = results.filter(r => !r.ok).length;
    state.history.push({ ts: state.lastRun, total: results.length, ok: results.length - fail, fail });
    if (state.history.length > c.historyLimit) state.history = state.history.slice(-c.historyLimit);
    if (fail > 0 && c.alert.enabled) fireAlert(c.alert, results.filter(r => !r.ok));
    return results;
  } finally {
    state.running = false;
  }
}

// Optional alert: ONLY argv-spawn of `am broadcast -a <action>`. Default OFF.
function fireAlert(alert, failed) {
  const action = validAction(alert.action) ? alert.action : DEFAULT_ACTION;
  try {
    const ch = spawn('am', ['broadcast', '-a', action, '--es', 'failed', failed.map(f => f.name).join(',').slice(0, 300)], { stdio: 'ignore' });
    ch.on('error', () => {});
    state.lastAlert = { ts: new Date().toISOString(), action, count: failed.length, names: failed.map(f => f.name) };
  } catch (e) { /* am may not be present — silently ignore */ }
}

const APP_DEF = {
  onSetup(body) {
    return {
      checks: Array.isArray(body.checks) ? normChecks(body.checks) : DEFAULT_CHECKS.slice(),
      timeoutMs: Math.min(30000, Math.max(200, Number(body.timeoutMs) || 2000)),
      historyLimit: Math.min(1000, Math.max(5, Number(body.historyLimit) || 50)),
      intervalSec: Math.max(0, Number(body.intervalSec) || 0),
      alert: { enabled: false, action: validAction(body.alertAction) ? body.alertAction : DEFAULT_ACTION }
    };
  },
  async status() {
    const c = cfg();
    const r = state.lastResults;
    const fail = r.filter(x => !x.ok).length;
    return {
      summary: { total: c.checks.length, ok: r.length - fail, fail, lastRun: state.lastRun, running: state.running },
      config: { checks: c.checks, timeoutMs: c.timeoutMs, intervalSec: c.intervalSec, historyLimit: c.historyLimit, alert: c.alert },
      results: r,
      history: state.history.slice(-30),
      lastAlert: state.lastAlert
    };
  },
  async routes(ctx) {
    const { req, res, method, pathname, json, readBody } = ctx;

    // --- read (open) ---
    if (method === 'GET' && pathname === '/api/v1/checks') { json(res, 200, { ok: true, checks: cfg().checks }); return true; }
    if (method === 'GET' && pathname === '/api/v1/results') { json(res, 200, { ok: true, lastRun: state.lastRun, results: state.lastResults, history: state.history.slice(-30) }); return true; }

    // --- mutating (token + origin enforced by the kit) ---
    if (method === 'POST' && pathname === '/api/v1/checks') {
      const d = await readBody(req) || {};
      if (!Array.isArray(d.checks)) { json(res, 400, { ok: false, message: 'checks[] required' }); return true; }
      const merged = Object.assign({}, app.loadConfig(), { checks: normChecks(d.checks) });
      app.saveConfig(merged);
      json(res, 200, { ok: true, checks: cfg().checks });
      return true;
    }
    if (method === 'POST' && pathname === '/api/v1/alert') {
      const d = await readBody(req) || {};
      const cur = app.loadConfig() || {};
      const action = validAction(d.action) ? d.action : ((cur.alert && validAction(cur.alert.action)) ? cur.alert.action : DEFAULT_ACTION);
      const merged = Object.assign({}, cur, { alert: { enabled: !!d.enabled, action } });
      app.saveConfig(merged);
      json(res, 200, { ok: true, alert: cfg().alert });
      return true;
    }
    if (method === 'POST' && pathname === '/api/v1/run') {
      const results = await runAll();
      const fail = results.filter(r => !r.ok).length;
      json(res, 200, { ok: true, ran: results.length, ok_count: results.length - fail, fail, results, lastRun: state.lastRun });
      return true;
    }
    return false;
  }
};

if (require.main === module) {
  app.serve(APP_DEF);
  const iv = cfg().intervalSec;
  if (iv >= 5) { const t = setInterval(() => { runAll().catch(() => {}); }, iv * 1000); if (t.unref) t.unref(); }
}
module.exports = { APP_DEF, runCheck, runAll, normChecks, DEFAULT_CHECKS };
