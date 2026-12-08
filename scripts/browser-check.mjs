// Local-only browser verification. Never seeds a real Firebase project.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { logsDirectory } from './logs.mjs';
import { chromium, expect } from '@playwright/test';
import { initializeTestEnvironment } from '@firebase/rules-unit-testing';
import { collection, doc, getDoc, getDocs, setDoc, updateDoc, Timestamp } from 'firebase/firestore';
import { randomUUID } from 'node:crypto';

function reportBrowserResult(message) {
  mkdirSync(logsDirectory, { recursive: true });
  writeFileSync(join(logsDirectory, 'browser-output.log'), `${message}\n`);
  console.log(message);
}

const baseURL = process.env.VENILITY_PREVIEW_URL || 'http://127.0.0.1:5174';
if (!['127.0.0.1', 'localhost'].includes(new URL(baseURL).hostname))
  throw new Error('Browser verification requires a loopback Vite URL.');
const environment = await initializeTestEnvironment({
  projectId: 'demo-venility',
  firestore: { host: '127.0.0.1', port: 8080, rules: readFileSync('firestore.rules', 'utf8') },
});
await environment.clearFirestore();
const password = `Demo-${randomUUID()}`;
const users = {};
for (const role of ['admin', 'officer', 'student']) {
  const email = `${role}-${Date.now()}@example.com`;
  const response = await fetch(
    'http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:signUp?key=demo-key',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password, returnSecureToken: true }),
    },
  );
  const account = await response.json();
  if (!account.localId) throw new Error(JSON.stringify(account));
  users[role] = { email, uid: account.localId };
  await environment.withSecurityRulesDisabled((context) =>
    setDoc(doc(context.firestore(), 'users', account.localId), {
      fullName: `${role[0].toUpperCase()}${role.slice(1)} Demo`,
      email,
      role,
      organizationId: null,
      createdAt: Timestamp.now(),
    }),
  );
}
mkdirSync('.screenshots', { recursive: true });
const browser = await chromium.launch({ channel: 'msedge', headless: true });
const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
context.setDefaultTimeout(15_000);
// Even a misconfigured Vite server must not send these test actions to a live project.
const blockedExternalAssets = new Set();
await context.route('**/*', (route) => {
  const requestUrl = route.request().url();
  const hostname = new URL(requestUrl).hostname;
  if (['127.0.0.1', 'localhost'].includes(hostname)) return route.continue();
  if (hostname === 'fonts.googleapis.com' || hostname === 'fonts.gstatic.com')
    blockedExternalAssets.add(requestUrl);
  return route.abort();
});
const errors = [];
context.on('page', (target) => {
  target.on('pageerror', (error) => errors.push(error.message));
  target.on('console', (message) => {
    const { url } = message.location();
    if (message.type() === 'error' && !blockedExternalAssets.has(url))
      errors.push(`${message.text()} (${url})`);
  });
});
const page = await context.newPage();
page.on('dialog', (dialog) => dialog.accept('Verified in local demo'));
async function login(role, target = page) {
  await target.goto(`${baseURL}/login`);
  await target.getByLabel('Email address', { exact: true }).fill(users[role].email);
  await target.getByLabel('Password', { exact: true }).fill(password);
  await target.getByRole('button', { name: 'Sign in', exact: true }).click();
  await target
    .getByRole('heading', { name: `Hello, ${role[0].toUpperCase()}${role.slice(1)}.` })
    .waitFor();
}
const section = async (name, target = page) =>
  target.getByRole('navigation').getByRole('button', { name, exact: true }).click();
const logout = async () => {
  await page.getByRole('button', { name: 'Sign out', exact: true }).click();
  await page.getByRole('button', { name: 'Sign in', exact: true }).waitFor();
};
try {
  await page.goto(`${baseURL}/login`);
  await page.screenshot({ path: '.screenshots/login-desktop.png', fullPage: true });
  await page.getByRole('button', { name: 'Create an account', exact: true }).click();
  const registrationPassword = page.getByLabel('Password', { exact: true });
  await expect(registrationPassword).toHaveValue('');
  await expect(registrationPassword).toHaveAttribute('type', 'password');
  await page.getByLabel('Full name').fill('Browser Student');
  await page.getByLabel('Email address').fill(`registration-${randomUUID()}@example.com`);
  await registrationPassword.fill(password);
  await page.getByRole('button', { name: 'Show password' }).focus();
  await page.keyboard.press('Space');
  await expect(registrationPassword).toHaveAttribute('type', 'text');
  await page.keyboard.press('Enter');
  await expect(registrationPassword).toHaveAttribute('type', 'password');
  await expect(registrationPassword).toHaveValue(password);
  await page.getByRole('button', { name: 'Create student account' }).click();
  await expect(page.getByRole('heading', { name: 'Hello, Browser.' })).toBeVisible();
  await logout();
  await login('officer');
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Hello, Officer.' })).toBeVisible();
  await expect(page.getByRole('alert')).toHaveCount(0);
  const directoryTab = await context.newPage();
  await directoryTab.goto(`${baseURL}/officer`);
  await expect(directoryTab.getByRole('heading', { name: 'Sign in', exact: true })).toBeVisible();
  await section('Organizations');
  await page.getByRole('button', { name: 'Add organization' }).click();
  await page.getByLabel('Organization name', { exact: true }).fill('Campus Computing Society');
  await page.getByLabel('Acronym', { exact: true }).fill('CCS');
  await page.getByLabel('Adviser name', { exact: true }).fill('Prof. Santos');
  await page.getByRole('button', { name: 'Add organization', exact: true }).click();
  await page.getByText('Campus Computing Society', { exact: true }).waitFor();
  await logout();
  await page.goto(`${baseURL}/admin`);
  await expect(page.getByRole('heading', { name: 'Sign in', exact: true })).toBeVisible();
  await login('admin');
  await login('student', directoryTab);
  await expect(
    directoryTab.getByRole('navigation').getByRole('button', { name: 'Rooms & facilities' }),
  ).toHaveCount(0);
  await section('Organizations', directoryTab);
  const directory = directoryTab.getByRole('table');
  await expect(directory.getByText('Campus Computing Society')).toBeVisible();
  await expect(
    directoryTab.getByRole('button', { name: /edit|archive|add organization/i }),
  ).toHaveCount(0);
  await section('Organizations');
  await page.getByRole('button', { name: 'Add organization', exact: true }).click();
  await page.getByLabel('Organization name').fill('Campus Arts League');
  await page.getByLabel('Acronym').fill('CAL');
  await page.getByLabel('Status', { exact: true }).selectOption('inactive');
  await page.getByRole('button', { name: 'Add organization', exact: true }).click();
  const artsRow = page.getByRole('row', { name: /Campus Arts League/ });
  await expect(artsRow.getByText('inactive', { exact: true })).toBeVisible();
  await expect(directory.getByText('Campus Arts League')).toHaveCount(0);
  await artsRow.getByRole('button', { name: 'Edit', exact: true }).click();
  await expect(page.getByRole('dialog', { name: 'Edit Campus Arts League' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Add organization', exact: true })).toHaveCount(0);
  await page.getByLabel('Status', { exact: true }).selectOption('active');
  await page.getByRole('button', { name: 'Cancel', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Add organization', exact: true })).toBeVisible();
  await expect(artsRow.getByText('inactive', { exact: true })).toBeVisible();
  await artsRow.getByRole('button', { name: 'Edit', exact: true }).click();
  await page.getByLabel('Status', { exact: true }).selectOption('active');
  await page.getByRole('button', { name: 'Save changes', exact: true }).click();
  await expect(directory.getByText('Campus Arts League')).toBeVisible();
  await directoryTab.getByRole('searchbox').fill('cal');
  await expect(directory.getByText('Campus Computing Society')).toHaveCount(0);
  await expect(directory.getByText('Campus Arts League')).toBeVisible();
  await section('Rooms & facilities');
  await page.getByRole('button', { name: 'Add room' }).click();
  await page.getByLabel('Room name', { exact: true }).fill('Innovation Laboratory');
  await page.getByLabel('Building / location', { exact: true }).fill('IT Building');
  await page.getByLabel('Capacity', { exact: true }).fill('40');
  await page.getByRole('button', { name: 'Add room', exact: true }).click();
  await page.getByText('Innovation Laboratory', { exact: true }).waitFor();
  const roomRow = page.getByRole('row', { name: /Innovation Laboratory/ });
  await expect(page.getByRole('button', { name: 'Archive', exact: true })).toHaveCount(0);
  await page.setViewportSize({ width: 390, height: 844 });
  await roomRow.getByRole('button', { name: 'Edit', exact: true }).click();
  const roomEditor = page.getByRole('dialog', { name: 'Edit Innovation Laboratory' });
  await expect(roomEditor).toBeVisible();
  await expect(roomEditor.getByLabel('Room name')).toBeFocused();
  const bounds = await roomEditor.boundingBox();
  expect(bounds.x + bounds.width).toBeLessThanOrEqual(390);
  await expect(page.getByRole('button', { name: 'Add room', exact: true })).toHaveCount(0);
  await page.getByLabel('Capacity', { exact: true }).fill('2');
  await page.keyboard.press('Escape');
  await expect(roomEditor).not.toBeVisible();
  await expect(page.getByRole('button', { name: 'Add room', exact: true })).toBeVisible();
  await expect(roomRow.getByText('40 people')).toBeVisible();
  await page.setViewportSize({ width: 1440, height: 1000 });
  await roomRow.getByRole('button', { name: 'Edit', exact: true }).click();
  await page.getByLabel('Equipment (separated by commas)').fill('Projector');
  await page.getByRole('button', { name: 'Save changes', exact: true }).click();
  await expect(roomRow.getByText('Projector')).toBeVisible();
  await logout();
  await login('officer');
  await section('Organizations');
  await expect(page.getByRole('row', { name: /Campus Arts League/ })).toBeVisible();
  await expect(
    page.getByRole('row', { name: /Campus Arts League/ }).getByRole('button', { name: 'Edit' }),
  ).toHaveCount(0);
  await expect(
    page.getByRole('row', { name: /Campus Computing Society/ }).getByText('Your organization'),
  ).toBeVisible();
  await section('Events');
  await page.getByRole('button', { name: 'Create event', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Create event', exact: true })).toHaveCount(0);
  await page.getByRole('button', { name: 'Cancel', exact: true }).click();
  await page.getByRole('button', { name: 'Create event', exact: true }).click();
  await expect(page.getByLabel('Organizing organization').getByRole('option')).toHaveCount(2);
  await page.getByLabel('Event title', { exact: true }).fill('React Campus Workshop');
  await page
    .getByLabel('Room / venue', { exact: true })
    .selectOption({ label: 'Innovation Laboratory · 40 people' });
  await page.getByLabel('Expected participants', { exact: true }).fill('30');
  await page.getByLabel('Start (Philippine time)', { exact: true }).fill('2030-06-01T09:00');
  await page.getByLabel('End (Philippine time)', { exact: true }).fill('2030-06-01T08:59');
  await expect(page.getByRole('button', { name: 'Save draft' })).toBeDisabled();
  await page.getByLabel('End (Philippine time)', { exact: true }).fill('2030-06-01T09:00');
  await expect(page.getByText('The end date and time must be after the start.')).toBeVisible();
  await page.getByLabel('End (Philippine time)', { exact: true }).fill('2030-06-01T12:00');
  await page
    .getByLabel('Description', { exact: true })
    .fill('Build your first component and meet your campus community.');
  await page.getByRole('button', { name: 'Save draft' }).click();
  await page.getByRole('button', { name: 'Edit', exact: true }).click();
  const eventEditor = page.getByRole('dialog', { name: 'Edit React Campus Workshop' });
  await expect(eventEditor).toBeVisible();
  await expect(page.getByRole('button', { name: 'Create event', exact: true })).toHaveCount(0);
  await page.getByLabel('Start (Philippine time)', { exact: true }).fill('2030-06-01T12:00');
  await expect(eventEditor.getByRole('button', { name: 'Save changes' })).toBeDisabled();
  await page.getByLabel('End (Philippine time)', { exact: true }).fill('2030-06-02T01:00');
  await eventEditor.getByRole('button', { name: 'Save changes' }).click();
  await page.getByRole('button', { name: 'Submit for approval' }).click();
  await page.getByText('Event marked pending.', { exact: true }).waitFor();
  await page.getByRole('heading', { name: 'React Campus Workshop', exact: true }).waitFor();
  await page.screenshot({ path: '.screenshots/officer-desktop.png', fullPage: true });
  await logout();
  await login('admin');
  await section('Events');
  await page.getByRole('button', { name: 'Reject', exact: true }).click();
  await expect(page.getByText('Event marked rejected.')).toBeVisible();
  await logout();
  await login('officer');
  await section('Events');
  await expect(page.getByText(/Last rejection:\s*Verified in local demo/)).toBeVisible();
  await page.getByRole('button', { name: 'Edit', exact: true }).click();
  await expect(eventEditor.getByLabel('Event title')).toHaveValue('React Campus Workshop');
  await eventEditor.getByLabel('Expected participants').fill('99');
  await eventEditor.getByRole('button', { name: 'Save changes' }).click();
  await expect(eventEditor.getByRole('alert')).toContainText('enough capacity');
  await expect(eventEditor.getByLabel('Expected participants')).toHaveValue('99');
  await eventEditor.getByLabel('Expected participants').fill('30');
  await eventEditor.getByRole('button', { name: 'Save changes' }).click();
  await expect(eventEditor).not.toBeVisible();
  await page.getByRole('button', { name: 'Resubmit for approval' }).click();
  await expect(page.getByText('Event marked pending.')).toBeVisible();
  await logout();
  await login('admin');
  await section('Reservations');
  await page.getByRole('button', { name: 'Approve event', exact: true }).click();
  await page.getByText('Event approved and room confirmed.', { exact: true }).waitFor();
  await section('Events');
  await expect(
    page.getByRole('region', { name: 'Current Events' }).getByText('approved', { exact: true }),
  ).toBeVisible();
  await section('Overview');
  await page.getByText('Upcoming events', { exact: true }).waitFor();
  await page.screenshot({ path: '.screenshots/admin-desktop.png', fullPage: true });
  await logout();
  await login('student');
  await section('Organizations');
  await page.getByRole('button', { name: 'View details for Campus Computing Society' }).click();
  await expect(
    page.getByRole('region', { name: 'Organization details' }).getByText(/React Campus Workshop/),
  ).toBeVisible();
  await section('Events');
  await expect(
    page
      .getByRole('region', { name: 'Current Events' })
      .getByText('React Campus Workshop', { exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole('region', { name: 'Completed Events' }).getByText('No completed events found.'),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Register for event' }).click();
  await page.getByText(/You’re registered/).waitFor();
  await section('My registrations');
  await page.getByText('React Campus Workshop', { exact: true }).waitFor();
  await logout();
  await login('officer');
  await section('Rooms & facilities');
  await expect(page.getByRole('button', { name: 'Edit', exact: true })).toHaveCount(0);
  await page.getByRole('button', { name: 'View details for Innovation Laboratory' }).click();
  const roomDetails = page.getByRole('region', { name: 'Room details' });
  await expect(roomDetails.getByText(/Current availability:\s*Available/)).toBeVisible();
  await roomDetails.getByLabel('Proposed start (Philippine time)').fill('2030-06-01T23:00');
  await roomDetails.getByLabel('Proposed end (Philippine time)').fill('2030-06-02T02:00');
  await expect(roomDetails.getByRole('status')).toHaveText('Unavailable — conflicting reservation');
  await expect(
    roomDetails.getByText('React Campus Workshop', { exact: true }).first(),
  ).toBeVisible();
  await roomDetails.getByLabel('Proposed start (Philippine time)').fill('2030-06-02T01:00');
  await expect(roomDetails.getByRole('status')).toHaveText('Available');
  await section('Events');
  await page.getByRole('button', { name: 'Create event', exact: true }).click();
  await page.getByLabel('Event title').fill('Conflicting proposal');
  await page.getByLabel('Description').fill('Conflicting event draft for smoke testing.');
  await page
    .getByLabel('Room / venue')
    .selectOption({ label: 'Innovation Laboratory · 40 people' });
  await page.getByLabel('Expected participants').fill('12');
  await page.getByLabel('Start (Philippine time)').fill('2030-06-01T23:00');
  await page.getByLabel('End (Philippine time)').fill('2030-06-02T02:00');
  await expect(
    page.getByText('Innovation Laboratory is unavailable during the selected schedule.'),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Save draft' }).click();
  await page.getByRole('button', { name: 'Submit for approval' }).click();
  await expect(page.getByText('Event marked pending.')).toBeVisible();
  const adminTab = await context.newPage();
  await login('admin', adminTab);
  await section('Events', adminTab);
  await adminTab
    .getByRole('article')
    .filter({ hasText: 'Conflicting proposal' })
    .getByRole('button', { name: 'Approve event' })
    .click();
  await expect(adminTab.getByRole('alert')).toContainText('React Campus Workshop');
  await expect(
    adminTab
      .getByRole('article')
      .filter({ hasText: 'Conflicting proposal' })
      .getByText('pending', { exact: true }),
  ).toBeVisible();
  await adminTab.close();
  await section('Participants & attendance');
  await expect(
    page
      .locator('optgroup[label="Approved Events"]')
      .getByRole('option', { name: 'React Campus Workshop' }),
  ).toHaveCount(1);
  await expect(page.getByRole('option', { name: 'Conflicting proposal' })).toHaveCount(0);
  const present = page.getByRole('button', { name: 'Present', exact: true });
  const absent = page.getByRole('button', { name: 'Absent', exact: true });
  await expect(page.getByRole('columnheader', { name: 'Actions' })).toHaveCSS(
    'text-align',
    'center',
  );
  await expect(present.locator('..')).toHaveCSS('justify-content', 'center');
  await expect(present).toBeEnabled();
  await expect(absent).toBeEnabled();
  await present.click();
  await page.getByText('Attendance recorded as present.', { exact: true }).waitFor();
  await expect(present).toBeDisabled();
  await expect(absent).toBeEnabled();
  await absent.click();
  await expect(absent).toBeDisabled();
  await expect(present).toBeEnabled();
  await page.reload();
  await section('Participants & attendance');
  await expect(absent).toBeDisabled();
  await present.click();
  await expect(present).toBeDisabled();
  await expect(absent).toBeEnabled();
  await logout();
  await login('student');
  await section('My registrations');
  await page.getByText('present', { exact: true }).waitFor();
  await section('Events');
  const studentHistory = page.getByRole('region', { name: 'Completed Events' });
  const studentCurrent = page.getByRole('region', { name: 'Current Events' });
  const officerTab = await context.newPage();
  officerTab.on('dialog', (dialog) => dialog.accept());
  await login('officer', officerTab);
  await section('Events', officerTab);
  const officerCurrent = officerTab.getByRole('region', { name: 'Current Events' });
  const officerCompleted = officerTab.getByRole('region', { name: 'Completed Events' });
  const officerCancelled = officerTab.getByRole('region', { name: 'Cancelled Events' });
  const secondTitle = 'Campus Demo Session';
  await environment.withSecurityRulesDisabled(async (local) => {
    const db = local.firestore();
    const events = await getDocs(collection(db, 'events'));
    const workshop = events.docs.find((record) => record.data().title === 'React Campus Workshop');
    const booking = await getDoc(doc(db, 'reservations', workshop.id));
    const second = doc(collection(db, 'events'));
    const times = {
      startsAt: Timestamp.fromMillis(Date.now() + 3_600_000),
      endsAt: Timestamp.fromMillis(Date.now() + 7_200_000),
    };
    await setDoc(second, { ...workshop.data(), ...times, title: secondTitle });
    await setDoc(doc(db, 'reservations', second.id), {
      ...booking.data(),
      ...times,
      eventId: second.id,
    });
  });
  await expect(officerCurrent.getByRole('heading', { level: 3 })).toHaveText([
    secondTitle,
    'React Campus Workshop',
    'Conflicting proposal',
  ]);
  await expect(studentCurrent.getByRole('heading', { name: secondTitle })).toBeVisible();
  await officerCurrent
    .getByRole('article')
    .filter({ hasText: secondTitle })
    .getByRole('button', { name: 'Cancel event' })
    .click();
  await expect(officerCancelled.getByRole('heading', { name: secondTitle })).toBeVisible();
  await expect(officerCurrent.getByRole('heading', { name: secondTitle })).toHaveCount(0);
  await expect(page.getByRole('heading', { name: secondTitle })).toHaveCount(0);
  await expect(page.getByRole('region', { name: 'Cancelled Events' })).toHaveCount(0);

  await environment.withSecurityRulesDisabled(async (local) => {
    const events = await getDocs(collection(local.firestore(), 'events'));
    const workshop = events.docs.find((record) => record.data().title === 'React Campus Workshop');
    await updateDoc(workshop.ref, {
      startsAt: Timestamp.fromMillis(Date.now() - 120_000),
      endsAt: Timestamp.fromMillis(Date.now() - 60_000),
    });
  });
  await officerTab.getByRole('button', { name: 'Mark completed' }).click();
  await expect(
    officerCompleted.getByRole('heading', { name: 'React Campus Workshop' }),
  ).toBeVisible();
  await expect(officerTab.getByRole('heading', { name: 'React Campus Workshop' })).toHaveCount(1);
  await expect(
    studentHistory.getByRole('heading', { name: 'React Campus Workshop' }),
  ).toBeVisible();
  await expect(studentHistory.getByText('completed', { exact: true })).toBeVisible();
  await expect(
    page.getByRole('region', { name: 'Current Events' }).getByText('React Campus Workshop'),
  ).toHaveCount(0);
  await page.reload();
  await section('Events');
  await expect(
    studentHistory.getByRole('heading', { name: 'React Campus Workshop' }),
  ).toBeVisible();
  await expect(page.getByRole('heading', { name: secondTitle })).toHaveCount(0);
  await officerTab.reload();
  await section('Events', officerTab);
  await expect(
    officerCompleted.getByRole('heading', { name: 'React Campus Workshop' }),
  ).toBeVisible();
  await expect(officerCancelled.getByRole('heading', { name: secondTitle })).toBeVisible();
  await section('Participants & attendance', officerTab);
  await expect(
    officerTab
      .locator('optgroup[label="Completed Events"]')
      .getByRole('option', { name: 'React Campus Workshop' }),
  ).toHaveCount(1);
  await expect(officerTab.getByRole('option', { name: secondTitle })).toHaveCount(0);
  await officerTab.close();
  await section('Overview');
  await page.getByText('Upcoming events', { exact: true }).waitFor();
  await page.screenshot({ path: '.screenshots/student-desktop.png', fullPage: true });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({ path: '.screenshots/student-mobile.png', fullPage: true });
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth);
  if (overflow) throw new Error('Mobile page overflows horizontally.');
  await section('Organizations');
  await page.getByRole('button', { name: 'View details for Campus Computing Society' }).click();
  await expect(page.getByRole('region', { name: 'Organization details' })).toBeVisible();
  if (await page.evaluate(() => document.documentElement.scrollWidth > innerWidth))
    throw new Error('Mobile organization directory overflows horizontally.');
  await logout();
  await page.getByRole('button', { name: 'Forgot password?' }).click();
  await page.getByLabel('Email address').fill(users.student.email);
  await page.getByRole('button', { name: 'Send reset link' }).click();
  await expect(page.getByText(/If an account exists/)).toBeVisible();
  const resetResponse = await fetch(
    'http://127.0.0.1:9099/emulator/v1/projects/demo-venility/oobCodes',
  );
  const { oobCodes } = await resetResponse.json();
  expect(
    oobCodes.some(
      (entry) => entry.email === users.student.email && entry.requestType === 'PASSWORD_RESET',
    ),
  ).toBe(true);
  if (errors.length) throw new Error(errors.join('\n'));
  reportBrowserResult(
    'PASS: authentication and role access; organization, room, and event edit dialogs; room archive removal and availability; rejection/revision/resubmission; atomic approval and conflict feedback; student history; attendance optgroups and corrections; and emulator password reset. No page or console errors or mobile overflow.',
  );
} catch (error) {
  await page.screenshot({ path: '.screenshots/failure.png', fullPage: true });
  reportBrowserResult(
    `FAIL: ${error.stack || error.message}\nCurrent page:\n${await page.locator('body').innerText()}`,
  );
  throw error;
} finally {
  await browser.close();
  await environment.cleanup();
}
