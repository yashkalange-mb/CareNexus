import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { currentIdentity, prefillVisibleForm, TEST_PASSWORD } from './prefill';
import { isoDate } from './scenarios';

// jsdom has no layout, so every element would look invisible to the helper.
beforeEach(() => {
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue({ width: 100, height: 20 } as DOMRect);
  localStorage.clear();
});
afterEach(() => {
  vi.restoreAllMocks();
  document.body.innerHTML = '';
});

const value = (name: string) => document.querySelector<HTMLInputElement>(`[name="${name}"]`)!.value;

describe('prefillVisibleForm', () => {
  it('fills empty fields of the page form with a yopmail identity and keeps typed values', async () => {
    document.body.innerHTML = `
      <main>
        <input name="search" type="search" placeholder="Search" />
        <form>
          <input name="givenName" />
          <input name="familyName" value="Typed" />
          <input name="email" type="email" />
          <input name="password" type="password" autocomplete="new-password" />
          <input name="phone" type="tel" />
          <input name="birthDate" type="date" />
          <label><input type="checkbox" name="acceptTerms" /> I accept the terms</label>
          <label><input type="checkbox" name="optional" /> Send me newsletters</label>
          <input type="radio" name="pick" value="a" /><input type="radio" name="pick" value="b" />
        </form>
      </main>`;
    const { fields, email, password } = await prefillVisibleForm(null);
    const identity = currentIdentity()!;

    expect(email).toMatch(/^cn\.[a-z]+\.[a-z]+\.[a-z0-9]+@yopmail\.com$/);
    expect(identity.email).toBe(email);
    expect(password).toBe(TEST_PASSWORD);
    expect(value('givenName')).toBe(identity.givenName);
    expect(value('familyName')).toBe('Typed');
    expect(value('email')).toBe(identity.email);
    expect(value('password')).toBe(TEST_PASSWORD);
    expect(value('phone')).toMatch(/^\+1555\d{7}$/);
    const age = new Date().getFullYear() - Number(value('birthDate').slice(0, 4));
    expect(value('birthDate')).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(age).toBeGreaterThanOrEqual(25);
    expect(age).toBeLessThanOrEqual(75);
    expect(value('search')).toBe('');
    expect(document.querySelector<HTMLInputElement>('[name="acceptTerms"]')!.checked).toBe(true);
    expect(document.querySelector<HTMLInputElement>('[name="optional"]')!.checked).toBe(false);
    expect(document.querySelector<HTMLInputElement>('[value="a"]')!.checked).toBe(true);
    expect(fields).toHaveLength(7);
    expect(fields).toContainEqual({ label: 'email', value: identity.email });
    expect(fields).toContainEqual({ label: 'I accept the terms', value: 'Checked' });
  });

  it('reports only what a form without email or password received, and forgets nothing it did not use', async () => {
    document.body.innerHTML = `<main><form><input name="email" type="email" /></form></main>`;
    const { email: earlier } = await prefillVisibleForm(null);
    document.body.innerHTML = `
      <div role="dialog">
        <label for="t">Title <span>*</span></label><input id="t" name="title" />
        <label for="s">Start date (optional)</label><input id="s" name="periodStart" type="date" />
      </div>`;
    const result = await prefillVisibleForm(null);
    expect(result.email).toBeUndefined();
    expect(result.password).toBeUndefined();
    expect(result.fields.map((f) => f.label)).toEqual(['Title', 'Start date']);
    expect(JSON.stringify(result.fields)).not.toMatch(/yopmail|Test@/);
    expect(currentIdentity()?.email).toBe(earlier);
  });

  it('fills only the open dialog when there is one', async () => {
    document.body.innerHTML = `
      <main><form><input name="email" type="email" /></form></main>
      <div role="dialog"><input name="givenName" /></div>`;
    await prefillVisibleForm(null);
    expect(value('givenName')).not.toBe('');
    expect(value('email')).toBe('');
  });

  it('reuses the last identity on a sign-in form', async () => {
    document.body.innerHTML = `<main><form><input name="email" type="email" /></form></main>`;
    const { email } = await prefillVisibleForm(null);
    document.body.innerHTML = `
      <main><form>
        <input name="email" type="email" />
        <input name="password" type="password" autocomplete="current-password" />
      </form></main>`;
    const signIn = await prefillVisibleForm(null);
    expect(signIn.email).toBe(email);
    expect(signIn.password).toBe(TEST_PASSWORD);
    expect(value('email')).toBe(email);
  });

  describe('content fits the form', () => {
    const dialog = (title: string, fields: string) => {
      document.body.innerHTML = `<main><h1>Jordan Larsen</h1></main><div role="dialog"><h2>${title}</h2>${fields}</div>`;
    };
    const daysFromToday = (ymd: string) =>
      Math.round((new Date(`${ymd}T00:00:00`).getTime() - new Date(`${isoDate(0)}T00:00:00`).getTime()) / 86_400_000);

    it('new care plan: a named plan, a matching description and a period that ends after it starts', async () => {
      dialog(
        'New care plan',
        `<label for="t">Title</label><input id="t" name="title" />
         <label for="d">Description</label><textarea id="d" name="description"></textarea>
         <label for="s">Start date</label><input id="s" name="periodStart" type="date" />
         <label for="e">End date</label><input id="e" name="periodEnd" type="date" />`,
      );
      await prefillVisibleForm(null);
      expect(value('title')).toMatch(/diabetes|blood pressure|knee|heart failure|asthma/i);
      expect(value('description').length).toBeGreaterThan(60);
      expect(value('description')).not.toMatch(/synthetic|prefill/i);
      expect(value('periodStart')).toBe(isoDate(0));
      expect(daysFromToday(value('periodEnd'))).toBeGreaterThanOrEqual(56);
    });

    it('goal and task follow the condition of the plan on the page', async () => {
      document.body.innerHTML = `<main><h1>Blood pressure control</h1></main>
        <div role="dialog"><h2>Add a goal</h2>
          <label for="g">Goal</label><textarea id="g" name="description"></textarea>
          <label for="t">Target date</label><input id="t" name="targetDate" type="date" />
        </div>`;
      await prefillVisibleForm(null);
      expect(value('description')).toMatch(/blood pressure|sodium|medication/i);
      expect(daysFromToday(value('targetDate'))).toBeGreaterThan(0);

      document.body.innerHTML = `<main><h1>Blood pressure control</h1></main>
        <div role="dialog"><h2>Add a task</h2>
          <label for="k">Task</label><textarea id="k" name="description"></textarea>
          <label for="u">Due date</label><input id="u" name="dueDate" type="date" />
        </div>`;
      await prefillVisibleForm(null);
      expect(value('description')).toMatch(/blood pressure|readings|potassium|medication/i);
      expect(daysFromToday(value('dueDate'))).toBeGreaterThan(0);
    });

    it('reason dialogs get a reason that fits the action', async () => {
      dialog('Request corrections', '<label for="r">Reason</label><textarea id="r" name="reason"></textarea>');
      await prefillVisibleForm(null);
      expect(value('reason')).toMatch(/check it and submit again/);

      dialog(
        'Withdraw consent: Communications',
        '<label for="r">Reason</label><textarea id="r" name="reason"></textarea>',
      );
      await prefillVisibleForm(null);
      expect(value('reason')).toMatch(/stop sharing/);
    });

    it('a new consent document gets a title and text for its type', async () => {
      dialog(
        'New consent document',
        `<label for="t">Title</label><input id="t" name="title" />
         <label for="c">Document text</label><textarea id="c" name="content"></textarea>`,
      );
      await prefillVisibleForm(null);
      expect(value('title').length).toBeGreaterThanOrEqual(3);
      expect(value('content').length).toBeGreaterThanOrEqual(20);
    });
  });
});
