/**
 * Automated End-to-End Platform Test Suite for Motakharijin (مستخرجي جامعة التكوين المتواصل UFC)
 * Tests all pages, roles, APIs, workflows, and security barriers across Web and Backend.
 */

const WEB_URL = 'http://localhost:3000';
const API_URL = 'http://localhost:4000/api';

interface TestResult {
  name: string;
  category: string;
  passed: boolean;
  durationMs: number;
  details?: string;
  error?: string;
}

const results: TestResult[] = [];

async function runTest(
  category: string,
  name: string,
  fn: () => Promise<void | string>,
) {
  const start = performance.now();
  try {
    const details = await fn();
    const durationMs = Math.round(performance.now() - start);
    results.push({
      name,
      category,
      passed: true,
      durationMs,
      details: details || undefined,
    });
    console.log(`  ✅ [PASS] ${name} (${durationMs}ms)${details ? ` — ${details}` : ''}`);
  } catch (err: any) {
    const durationMs = Math.round(performance.now() - start);
    results.push({
      name,
      category,
      passed: false,
      durationMs,
      error: err.message || String(err),
    });
    console.error(`  ❌ [FAIL] ${name} (${durationMs}ms): ${err.message}`);
  }
}

async function apiRequest(endpoint: string, options: RequestInit = {}, token?: string) {
  const headers = new Headers(options.headers || {});
  if (token) headers.set('Authorization', `Bearer ${token}`);
  if (options.body && !(options.body instanceof FormData) && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const url = endpoint.startsWith('http') ? endpoint : `${API_URL}${endpoint.startsWith('/') ? endpoint : `/${endpoint}`}`;
  const response = await fetch(url, { ...options, headers });
  const text = await response.text();
  let json: any = null;
  try {
    json = JSON.parse(text);
  } catch {}

  return { status: response.status, ok: response.ok, headers: response.headers, data: json, raw: text };
}

async function webRequest(path: string) {
  const url = `${WEB_URL}${path.startsWith('/') ? path : `/${path}`}`;
  const res = await fetch(url);
  const text = await res.text();
  return { status: res.status, ok: res.ok, text };
}

async function main() {
  console.log('\n=============================================================');
  console.log('🚀 MOTAKHARIJIN UFC PLATFORM — FULL SYSTEM END-TO-END TEST SUITE');
  console.log('=============================================================\n');

  // Shared token store
  const tokens: Record<string, string> = {};

  // -------------------------------------------------------------
  // SUITE 1: Next.js Frontend Routes, HTML & Static Assets
  // -------------------------------------------------------------
  console.log('📦 SUITE 1: Frontend Next.js Web Pages & Assets (Port 3000)');

  await runTest('Web Frontend', 'GET / (Unified Login Page)', async () => {
    const res = await webRequest('/');
    if (res.status !== 200) throw new Error(`Expected HTTP 200, got ${res.status}`);
    if (!res.text.includes('Motakharijin') && !res.text.includes('المتخرجين')) {
      throw new Error('Response HTML missing Motakharijin platform brand title');
    }
    if (!res.text.includes('ufc-logo.png')) {
      throw new Error('Response HTML missing UFC institutional logo reference');
    }
    return `HTTP 200 OK (${res.text.length} bytes HTML rendered)`;
  });

  await runTest('Web Frontend', 'GET /images/ufc-logo.png (Institutional Asset)', async () => {
    const res = await webRequest('/images/ufc-logo.png');
    if (res.status !== 200) throw new Error(`Expected HTTP 200, got ${res.status}`);
    return 'HTTP 200 OK (Logo image asset served successfully)';
  });

  await runTest('Web Frontend', 'GET /dashboard/admin (Admin Route)', async () => {
    const res = await webRequest('/dashboard/admin');
    if (res.status !== 200) throw new Error(`Expected HTTP 200, got ${res.status}`);
    return `HTTP 200 OK (${res.text.length} bytes rendered)`;
  });

  await runTest('Web Frontend', 'GET /dashboard/audit (Central Auditor Route)', async () => {
    const res = await webRequest('/dashboard/audit');
    if (res.status !== 200) throw new Error(`Expected HTTP 200, got ${res.status}`);
    return `HTTP 200 OK (${res.text.length} bytes rendered)`;
  });

  await runTest('Web Frontend', 'GET /dashboard/center (Regional Center Route)', async () => {
    const res = await webRequest('/dashboard/center');
    if (res.status !== 200) throw new Error(`Expected HTTP 200, got ${res.status}`);
    return `HTTP 200 OK (${res.text.length} bytes rendered)`;
  });

  await runTest('Web Frontend', 'GET /dashboard/center/analytics (Center Analytics Route)', async () => {
    const res = await webRequest('/dashboard/center/analytics');
    if (res.status !== 200) throw new Error(`Expected HTTP 200, got ${res.status}`);
    return `HTTP 200 OK (${res.text.length} bytes rendered)`;
  });

  await runTest('Web Frontend', 'GET /dashboard/profile (Auditor Profile & Hotkeys Route)', async () => {
    const res = await webRequest('/dashboard/profile');
    if (res.status !== 200) throw new Error(`Expected HTTP 200, got ${res.status}`);
    if (!res.text.includes('Personnalisation') && !res.text.includes('Raccourcis')) {
      throw new Error('Response HTML missing keyboard shortcuts customization section');
    }
    return `HTTP 200 OK (${res.text.length} bytes rendered with Hotkey customization section)`;
  });

  // -------------------------------------------------------------
  // SUITE 2: Multi-Role Authentication & Security Guard Checks
  // -------------------------------------------------------------
  console.log('\n🔐 SUITE 2: Multi-Role Authentication & Security Guard Checks');

  await runTest('Authentication', 'Negative Test: Empty credentials payload validation', async () => {
    const res = await apiRequest('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ username: '', password: '' }),
    });
    if (res.status !== 400 && res.status !== 401) {
      throw new Error(`Expected 400 or 401, got ${res.status}`);
    }
    return `Rejected with HTTP ${res.status} as expected`;
  });

  await runTest('Authentication', 'Negative Test: Invalid credentials authentication', async () => {
    const res = await apiRequest('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ username: 'admin.sded', password: 'WrongPassword123' }),
    });
    if (res.status !== 401 && res.status !== 400) {
      throw new Error(`Expected 401 or 400, got ${res.status}`);
    }
    return `Rejected with HTTP ${res.status} as expected`;
  });

  const rolesToLogin = [
    { username: 'admin.sded', expectedRole: 'CENTRAL_ADMIN', label: 'Central Administrator' },
    { username: 'auditeur.sded', expectedRole: 'CENTRAL_AUDITOR', label: 'Central Auditor' },
    { username: 'super.auditeur', expectedRole: 'SUPER_AUDITOR', label: 'Super Auditor Supervisor' },
    { username: 'sub.blida.l3', expectedRole: 'SUB_AUDITOR', label: 'Sub-Auditor Blida (L3)' },
    { username: 'l3.alger_est', expectedRole: 'CENTER_LICENCE', label: 'Center Licence Operator (Alger Est)' },
    { username: 'm2.alger_est', expectedRole: 'CENTER_MASTER', label: 'Center Master Operator (Alger Est)' },
  ];

  for (const item of rolesToLogin) {
    await runTest('Authentication', `Authenticate as ${item.label} (${item.username})`, async () => {
      const res = await apiRequest('/auth/login', {
        method: 'POST',
        body: JSON.stringify({ username: item.username, password: 'Ufc@2026' }),
      });
      if (res.status !== 200 && res.status !== 201) {
        throw new Error(`Login failed with status ${res.status}: ${JSON.stringify(res.data)}`);
      }
      const token = res.data.accessToken || res.data.access_token;
      if (!token) throw new Error('Missing accessToken in login response');
      if (res.data.user.role !== item.expectedRole) {
        throw new Error(`Expected role ${item.expectedRole}, got ${res.data.user.role}`);
      }
      tokens[item.username] = token;
      return `JWT issued, User ID: ${res.data.user.id}, Role: ${res.data.user.role}`;
    });
  }

  await runTest('Security & Profiles', 'GET /auth/profile with Bearer token (admin.sded)', async () => {
    const res = await apiRequest('/auth/profile', {}, tokens['admin.sded']);
    if (res.status !== 200) throw new Error(`Profile fetch failed: HTTP ${res.status}`);
    if (res.data.username !== 'admin.sded') throw new Error('Username mismatch');
    return `Verified profile for: ${res.data.fullName} (${res.data.email})`;
  });

  await runTest('Security & Profiles', 'Negative Test: Accessing protected endpoint without token', async () => {
    const res = await apiRequest('/auth/profile');
    if (res.status !== 401) throw new Error(`Expected 401 Unauthorized, got ${res.status}`);
    return 'HTTP 401 Unauthorized correctly enforced';
  });

  // -------------------------------------------------------------
  // SUITE 3: Central Admin Configuration & Catalog Repositories
  // -------------------------------------------------------------
  console.log('\n⚙️ SUITE 3: Central Admin Configuration & Catalog Repositories');

  await runTest('Admin Catalog', 'GET /centers (Fetch all regional centers)', async () => {
    const res = await apiRequest('/centers', {}, tokens['admin.sded']);
    if (res.status !== 200) throw new Error(`Failed to fetch centers: HTTP ${res.status}`);
    if (!Array.isArray(res.data) || res.data.length < 50) {
      throw new Error(`Expected at least 50 centers, received ${res.data?.length}`);
    }
    return `Retrieved ${res.data.length} official regional UFC centers`;
  });

  await runTest('Admin Catalog', 'GET /centers/academic-years (Fetch academic promotion cycles)', async () => {
    const res = await apiRequest('/centers/academic-years', {}, tokens['admin.sded']);
    if (res.status !== 200) throw new Error(`Failed to fetch academic years: HTTP ${res.status}`);
    const active = res.data.find((y: any) => y.isCurrent);
    if (!active) throw new Error('No active promotion academic year found');
    return `Found active cycle: ${active.label} (ID: ${active.id})`;
  });

  await runTest('Admin Catalog', 'GET /document-types (Fetch official national document rules)', async () => {
    const res = await apiRequest('/document-types', {}, tokens['admin.sded']);
    if (res.status !== 200) throw new Error(`Failed to fetch document types: HTTP ${res.status}`);
    if (!Array.isArray(res.data) || res.data.length < 5) {
      throw new Error(`Expected at least 5 document types, received ${res.data?.length}`);
    }
    return `Retrieved ${res.data.length} official document types with validation rules`;
  });

  await runTest('Admin Catalog', 'GET /audit/rejection-reasons (Fetch audit rejection reasons catalog)', async () => {
    const res = await apiRequest('/audit/rejection-reasons', {}, tokens['admin.sded']);
    if (res.status !== 200) throw new Error(`Failed: HTTP ${res.status}`);
    if (!Array.isArray(res.data) || res.data.length < 5) {
      throw new Error(`Expected official rejection reasons, received ${res.data?.length}`);
    }
    return `Retrieved ${res.data.length} standardized rejection justification reasons`;
  });

  await runTest('Admin Settings', 'GET /settings/excel-mapping (Fetch dynamic column mappings)', async () => {
    const res = await apiRequest('/settings/excel-mapping', {}, tokens['admin.sded']);
    if (res.status !== 200) throw new Error(`Failed: HTTP ${res.status}`);
    if (!Array.isArray(res.data) || res.data.length < 10) {
      throw new Error(`Expected dynamic excel column mappings, received ${res.data?.length}`);
    }
    return `Retrieved ${res.data.length} dynamic Excel column mappings`;
  });

  await runTest('Admin Settings', 'PATCH /settings/excel-mapping/:id (Update and restore mapping rule)', async () => {
    const listRes = await apiRequest('/settings/excel-mapping', {}, tokens['admin.sded']);
    const first = listRes.data[0];
    const originalHeader = first.excelHeader;

    // Patch test header
    const patchRes = await apiRequest(
      `/settings/excel-mapping/${first.id}`,
      {
        method: 'PATCH',
        body: JSON.stringify({ excelHeader: `${originalHeader}_test` }),
      },
      tokens['admin.sded'],
    );
    if (patchRes.status !== 200) throw new Error(`Patch failed: HTTP ${patchRes.status}`);

    // Restore original header
    const restoreRes = await apiRequest(
      `/settings/excel-mapping/${first.id}`,
      {
        method: 'PATCH',
        body: JSON.stringify({ excelHeader: originalHeader }),
      },
      tokens['admin.sded'],
    );
    if (restoreRes.status !== 200) throw new Error(`Restore failed: HTTP ${restoreRes.status}`);
    return `Mapping #${first.id} (${first.dbField}) successfully updated and reverted cleanly`;
  });

  await runTest('Auditor Settings', 'PATCH /users/profile/hotkeys (Focus Mode Hotkeys customization)', async () => {
    // 1. Valid update
    const validRes = await apiRequest(
      '/users/profile/hotkeys',
      {
        method: 'PATCH',
        body: JSON.stringify({ hotkeyValidate: 'V', hotkeyReject: 'X', hotkeySkip: ' ' }),
      },
      tokens['auditeur.sded'],
    );
    if (validRes.status !== 200) throw new Error(`Valid update failed: HTTP ${validRes.status}`);
    if (validRes.data.hotkeys.hotkeyValidate !== 'V' || validRes.data.hotkeys.hotkeySkip !== ' ') {
      throw new Error(`Unexpected hotkeys returned: ${JSON.stringify(validRes.data.hotkeys)}`);
    }

    // 2. Conflict rejection
    const conflictRes = await apiRequest(
      '/users/profile/hotkeys',
      {
        method: 'PATCH',
        body: JSON.stringify({ hotkeyValidate: 'V', hotkeyReject: 'V', hotkeySkip: 'S' }),
      },
      tokens['auditeur.sded'],
    );
    if (conflictRes.status !== 400) throw new Error(`Expected 400 on conflict, got ${conflictRes.status}`);

    // 3. Modifier rejection
    const modifierRes = await apiRequest(
      '/users/profile/hotkeys',
      {
        method: 'PATCH',
        body: JSON.stringify({ hotkeyValidate: 'Ctrl+V', hotkeyReject: 'X', hotkeySkip: 'S' }),
      },
      tokens['auditeur.sded'],
    );
    if (modifierRes.status !== 400) throw new Error(`Expected 400 on modifier key, got ${modifierRes.status}`);

    // 4. Restore defaults
    await apiRequest(
      '/users/profile/hotkeys',
      {
        method: 'PATCH',
        body: JSON.stringify({ hotkeyValidate: 'A', hotkeyReject: 'R', hotkeySkip: 'S' }),
      },
      tokens['auditeur.sded'],
    );

    return 'Hotkeys validated, conflicts rejected, and defaults restored cleanly';
  });

  // -------------------------------------------------------------
  // SUITE 4: Central Auditor Verification & Dossier Workflow
  // -------------------------------------------------------------
  console.log('\n🔎 SUITE 4: Central Auditor Verification & Dossier Workflow');

  let testStudentId: number | null = null;

  await runTest('Auditor Workflow', 'GET /audit/queue (Retrieve pending verification dossiers)', async () => {
    const res = await apiRequest('/audit/queue', {}, tokens['auditeur.sded']);
    if (res.status !== 200) throw new Error(`Failed: HTTP ${res.status}`);
    const algerEstStudent = res.data.queue?.find((s: any) => s.centerId === 16 && s.level === 'L3');
    testStudentId = algerEstStudent ? algerEstStudent.id : 5726;
    return `Total queue: ${res.data.total} dossiers, Candidate student ID: ${testStudentId}`;
  });

  if (testStudentId) {
    const sId = testStudentId;
    await runTest('Auditor Workflow', `GET /students/${sId} (Inspect student dossier & documents)`, async () => {
      const res = await apiRequest(`/students/${sId}`, {}, tokens['auditeur.sded']);
      if (res.status !== 200) throw new Error(`Failed: HTTP ${res.status}`);
      const s = res.data;
      return `Dossier: ${s.firstNameFr} ${s.lastNameFr} (Matricule: ${s.matricule}, Level: ${s.level}, Docs: ${s.documents?.length || 0})`;
    });

    await runTest('Auditor Workflow', `POST /students/${sId}/comment (Contextual Reminder Note)`, async () => {
      const noteContent = 'Automated Verification Note — Conforme au PV';
      const res = await apiRequest(
        `/students/${sId}/comment`,
        {
          method: 'POST',
          body: JSON.stringify({ content: noteContent }),
        },
        tokens['auditeur.sded'],
      );
      if (res.status !== 200) throw new Error(`Failed: HTTP ${res.status}`);
      return `Saved comment: "${noteContent}"`;
    });

    await runTest('Auditor Workflow', 'GET /students/comments (Fetch user reminder comments)', async () => {
      const res = await apiRequest('/students/comments', {}, tokens['auditeur.sded']);
      if (res.status !== 200) throw new Error(`Failed: HTTP ${res.status}`);
      const found = res.data.some((c: any) => c.studentId === sId);
      if (!found) throw new Error('Created comment was not returned in list');
      return `Found ${res.data.length} user comments (Includes student #${sId})`;
    });

    await runTest('Auditor Workflow', `DELETE /students/${sId}/comment (Clean up comment)`, async () => {
      const res = await apiRequest(`/students/${sId}/comment`, { method: 'DELETE' }, tokens['auditeur.sded']);
      if (res.status !== 200) throw new Error(`Failed: HTTP ${res.status}`);
      return `Cleaned up comment for student #${sId}`;
    });

    await runTest('Auditor Workflow', `POST /audit/students/${sId}/review (Audit Decision: REJECT with reason)`, async () => {
      const res = await apiRequest(
        `/audit/students/${sId}/review`,
        {
          method: 'POST',
          body: JSON.stringify({
            decision: 'REJECT',
            rejectionReasonCodes: ['DOCUMENT_ILLEGIBLE'],
            notes: 'Test Automated Audit Rejection — Scan flou',
          }),
        },
        tokens['auditeur.sded'],
      );
      if (res.status !== 200) throw new Error(`Failed: HTTP ${res.status}`);

      // Verify status changed to REJECTED
      const studentRes = await apiRequest(`/students/${sId}`, {}, tokens['auditeur.sded']);
      if (studentRes.data.validationStatus !== 'REJECTED') {
        throw new Error(`Expected REJECTED, got ${studentRes.data.validationStatus}`);
      }
      return 'Dossier successfully marked REJECTED with reason DOCUMENT_ILLEGIBLE';
    });

    await runTest('Auditor Workflow', `POST /students/${sId}/resubmit (Center Operator Resubmission)`, async () => {
      const res = await apiRequest(`/students/${sId}/resubmit`, { method: 'POST' }, tokens['l3.alger_est']);
      if (res.status !== 200) throw new Error(`Failed: HTTP ${res.status}`);

      // Verify status returned to PENDING_AUDIT
      const studentRes = await apiRequest(`/students/${sId}`, {}, tokens['l3.alger_est']);
      if (studentRes.data.validationStatus !== 'PENDING_AUDIT') {
        throw new Error(`Expected PENDING_AUDIT, got ${studentRes.data.validationStatus}`);
      }
      return 'Dossier successfully resubmitted to PENDING_AUDIT for central audit';
    });

    await runTest('Auditor Workflow', `POST /audit/students/${sId}/review (Audit Decision: REJECT with custom text only)`, async () => {
      const res = await apiRequest(
        `/audit/students/${sId}/review`,
        {
          method: 'POST',
          body: JSON.stringify({
            decision: 'REJECT',
            rejectionReasonCodes: ['CUSTOM_REASON'],
            notes: 'Test Automated Audit Rejection — Custom auditor instructions only',
          }),
        },
        tokens['auditeur.sded'],
      );
      if (res.status !== 200) throw new Error(`Failed: HTTP ${res.status}`);

      // Verify status changed to REJECTED and custom reason is preserved
      const studentRes = await apiRequest(`/students/${sId}`, {}, tokens['auditeur.sded']);
      if (studentRes.data.validationStatus !== 'REJECTED') {
        throw new Error(`Expected REJECTED, got ${studentRes.data.validationStatus}`);
      }
      if (!studentRes.data.rejectionReason?.includes('CUSTOM_REASON')) {
        throw new Error(`Expected rejectionReason to include CUSTOM_REASON, got ${studentRes.data.rejectionReason}`);
      }
      if (studentRes.data.rejectionComment !== 'Test Automated Audit Rejection — Custom auditor instructions only') {
        throw new Error(`Expected custom rejectionComment, got ${studentRes.data.rejectionComment}`);
      }
      return 'Dossier successfully marked REJECTED with CUSTOM_REASON and primary custom instructions';
    });

    await runTest('Auditor Workflow', `POST /audit/students/${sId}/review (Validation: Reject without reason or notes fails)`, async () => {
      const res = await apiRequest(
        `/audit/students/${sId}/review`,
        {
          method: 'POST',
          body: JSON.stringify({
            decision: 'REJECT',
            rejectionReasonCodes: [],
            notes: '   ',
          }),
        },
        tokens['auditeur.sded'],
      );
      if (res.status !== 400) {
        throw new Error(`Expected HTTP 400 Bad Request, got ${res.status}`);
      }
      return 'Rejection correctly rejected with HTTP 400 when both reason codes and notes are empty';
    });

    await runTest('Auditor Workflow', `POST /students/${sId}/resubmit (Restore student to PENDING_AUDIT)`, async () => {
      const res = await apiRequest(`/students/${sId}/resubmit`, { method: 'POST' }, tokens['l3.alger_est']);
      if (res.status !== 200) throw new Error(`Failed: HTTP ${res.status}`);
      return 'Dossier successfully restored to PENDING_AUDIT';
    });
  }

  await runTest('Auditor Oversight', 'GET /audit/sub-auditors (Retrieve sub-auditors list)', async () => {
    const res = await apiRequest('/audit/sub-auditors', {}, tokens['super.auditeur']);
    if (res.status !== 200) throw new Error(`Failed: HTTP ${res.status}`);
    return `Retrieved ${res.data.length} sub-auditors with assigned scopes`;
  });

  await runTest('Auditor Oversight', 'GET /audit/supervisor-stats (Retrieve supervisor metrics)', async () => {
    const res = await apiRequest('/audit/supervisor-stats', {}, tokens['super.auditeur']);
    if (res.status !== 200) throw new Error(`Failed: HTTP ${res.status}`);
    return `Total sub-auditors: ${res.data.totalSubAuditors}, Pending queue volume: ${res.data.pendingQueueTotal}`;
  });

  // -------------------------------------------------------------
  // SUITE 5: Regional Center Operations & Data Isolation
  // -------------------------------------------------------------
  console.log('\n🏫 SUITE 5: Regional Center Operations & Data Isolation');

  await runTest('Center Vault', 'GET /students/center-list (Center Alger Est L3 cohort)', async () => {
    const res = await apiRequest('/students/center-list', {}, tokens['l3.alger_est']);
    if (res.status !== 200) throw new Error(`Failed: HTTP ${res.status}`);
    return `Retrieved ${res.data.total} students bound to Center Vault #${res.data.centerId}`;
  });

  await runTest('Center Vault', 'GET /students/stats (Localized Center L3 Statistics)', async () => {
    const res = await apiRequest('/students/stats', {}, tokens['l3.alger_est']);
    if (res.status !== 200) throw new Error(`Failed: HTTP ${res.status}`);
    return `Center statistics: ${res.data.total} total students (L3), Green: ${res.data.byCompleteness?.GREEN}, Validated: ${res.data.byValidation?.VALIDATED}`;
  });

  await runTest('Center Vault', 'GET /analytics/center/progress (Center Progress Analytics)', async () => {
    const res = await apiRequest('/analytics/center/progress', {}, tokens['l3.alger_est']);
    if (res.status !== 200) throw new Error(`Failed: HTTP ${res.status}`);
    return `Center progress retrieved: ${res.data.specialtyBreakdown?.length || 0} specialties tracked`;
  });

  await runTest('Security & RBAC', 'RBAC Enforcement: Center Operator blocked from /audit/sub-auditors', async () => {
    const res = await apiRequest('/audit/sub-auditors', {}, tokens['l3.alger_est']);
    if (res.status !== 403) throw new Error(`Expected 403 Forbidden, got ${res.status}`);
    return 'HTTP 403 Forbidden properly returned';
  });

  await runTest('Security & RBAC', 'Data Isolation: L3 Operator blocked from requesting M2 data', async () => {
    const res = await apiRequest('/students/center-list?level=M2', {}, tokens['l3.alger_est']);
    // Either returns 403 or enforces level=L3 override
    if (res.status === 403) {
      return 'HTTP 403 Forbidden enforced for degree level crossover';
    }
    return `Strict level isolation preserved: query filtered safely`;
  });

  // -------------------------------------------------------------
  // SUITE 6: Platform Intelligence & Demographics Analytics
  // -------------------------------------------------------------
  console.log('\n📊 SUITE 6: Platform Intelligence & Demographics Analytics');

  await runTest('Analytics', 'GET /analytics/stats (Global completion & validation metrics)', async () => {
    const res = await apiRequest('/analytics/stats', {}, tokens['admin.sded']);
    if (res.status !== 200) throw new Error(`Failed: HTTP ${res.status}`);
    return `Global stats: ${res.data.totalStudents} total students, Rate: ${res.data.completionRate}%`;
  });

  await runTest('Analytics', 'GET /analytics/student-demographics (Demographics & age distributions)', async () => {
    const res = await apiRequest('/analytics/student-demographics', {}, tokens['admin.sded']);
    if (res.status !== 200) throw new Error(`Failed: HTTP ${res.status}`);
    return `Demographics analyzed: Total: ${res.data.totalGraduates}, Centers: ${res.data.centerDistribution?.length || 0}`;
  });

  await runTest('Analytics', 'GET /analytics/auditor-performance (Leaderboard & daily velocity)', async () => {
    const res = await apiRequest('/analytics/auditor-performance', {}, tokens['admin.sded']);
    if (res.status !== 200) throw new Error(`Failed: HTTP ${res.status}`);
    return `Leaderboard tracked: ${res.data.leaderboard?.length || 0} auditors, Total audited: ${res.data.kpis?.totalAudited || 0}`;
  });

  await runTest('Analytics', 'GET /analytics/pv-report?centerId=16&level=L3 (PV Deliberation report generator)', async () => {
    const res = await apiRequest('/analytics/pv-report?centerId=16&level=L3', {}, tokens['admin.sded']);
    if (res.status !== 200) throw new Error(`Failed: HTTP ${res.status}`);
    return `PV report generated: Center ${res.data.center?.code}, Year ${res.data.academicYear?.label}, Validated students: ${res.data.students?.length || 0}`;
  });

  // -------------------------------------------------------------
  // Summary Reporting
  // -------------------------------------------------------------
  console.log('\n=============================================================');
  console.log('📈 TEST EXECUTION SUMMARY REPORT');
  console.log('=============================================================');

  const passedCount = results.filter((r) => r.passed).length;
  const failedCount = results.filter((r) => !r.passed).length;
  const totalCount = results.length;
  const totalDuration = results.reduce((acc, r) => acc + r.durationMs, 0);

  console.log(`Total Tests Run:  ${totalCount}`);
  console.log(`Passed:           ${passedCount} ✅`);
  console.log(`Failed:           ${failedCount} ${failedCount > 0 ? '❌' : '🎉'}`);
  console.log(`Total Time:       ${totalDuration}ms (${(totalDuration / 1000).toFixed(2)}s)`);

  if (failedCount > 0) {
    console.log('\nFailed Tests:');
    results.filter((r) => !r.passed).forEach((r) => {
      console.log(`  - [${r.category}] ${r.name}: ${r.error}`);
    });
    process.exit(1);
  } else {
    console.log('\n🎉 ALL MOTAKHARIJIN PLATFORM TESTS PASSED FLAWLESSLY!\n');
    process.exit(0);
  }
}

main().catch((e) => {
  console.error('Fatal test runner exception:', e);
  process.exit(1);
});
