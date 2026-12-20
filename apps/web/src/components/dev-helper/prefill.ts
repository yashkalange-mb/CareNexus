/**
 * Fills the form the user is looking at with synthetic test data. Works on any page without changing it: fields are
 * recognised by their `name` (react-hook-form's register sets it), then by type and label. Values are written the way
 * a browser would, through the native setter plus input/change events, so form libraries see a normal edit.
 *
 * Emails use yopmail.com: its inboxes are public and need no sign-up, so invitation links and verification codes the
 * API sends can be opened at https://yopmail.com. Never use it for anything but synthetic test data.
 */

import { birthDate, headingFor, isoDate, scenarioFor, type Scenario } from './scenarios';

export const TEST_PASSWORD = 'Test@1234567';
const IDENTITY_KEY = 'carenexus.devHelper.identity';
const YOPMAIL = 'yopmail.com';

export interface TestIdentity {
  givenName: string;
  familyName: string;
  email: string;
}

const GIVEN = ['Alex', 'Jordan', 'Riley', 'Morgan', 'Casey', 'Taylor', 'Avery', 'Quinn', 'Rowan', 'Emery'];
const FAMILY = ['Rivera', 'Patel', 'Nguyen', 'Okafor', 'Larsen', 'Moreau', 'Kim', 'Haddad', 'Silva', 'Novak'];
const pick = <T>(list: readonly T[]) => list[Math.floor(Math.random() * list.length)];

export function newIdentity(): TestIdentity {
  const givenName = pick(GIVEN);
  const familyName = pick(FAMILY);
  const suffix = Math.random().toString(36).slice(2, 7);
  const identity = {
    givenName,
    familyName,
    email: `cn.${givenName}.${familyName}.${suffix}`.toLowerCase() + `@${YOPMAIL}`,
  };
  return identity;
}

/** Remembered only once its email was actually typed into a form, i.e. it may now belong to an account. */
function rememberIdentity(identity: TestIdentity) {
  try {
    localStorage.setItem(IDENTITY_KEY, JSON.stringify(identity));
  } catch {
    /* storage unavailable: sign-in prefill just won't reuse it */
  }
}

/** The last identity whose email a prefill used, so a later sign-in form reuses the account it created. */
export function currentIdentity(): TestIdentity | null {
  try {
    const raw = localStorage.getItem(IDENTITY_KEY);
    return raw ? (JSON.parse(raw) as TestIdentity) : null;
  } catch {
    return null;
  }
}

export const inboxUrl = (email: string) =>
  `https://yopmail.com/?login=${encodeURIComponent(email.split('@')[0] ?? email)}`;

type Control = HTMLInputElement | HTMLTextAreaElement;

/** Value for a text-like control, or undefined to leave it alone. The form's scenario comes first. */
function valueFor(el: Control, id: TestIdentity, scenario: Scenario): string | undefined {
  const name = (el.getAttribute('name') ?? '').toLowerCase();
  const type = el instanceof HTMLInputElement ? el.type : 'textarea';
  const label = labelText(el).toLowerCase();
  const key = `${name} ${label}`;

  if (type === 'search' || /search|filter/.test(key)) return undefined;
  if (name === 'code' || /verification code|one-time/.test(label)) return undefined; // arrives by email

  const rule = scenario.text.find(([re]) => re.test(key));
  if (rule) return typeof rule[1] === 'function' ? rule[1]() : rule[1];

  if (type === 'password') return TEST_PASSWORD;
  if (type === 'email' || /email/.test(key)) return id.email;
  if (/given|first ?name/.test(key)) return id.givenName;
  if (/family|last ?name|surname/.test(key)) return id.familyName;
  if (/full ?name|display ?name/.test(key) || name === 'name') return `${id.givenName} ${id.familyName}`;
  if (type === 'tel' || /phone|mobile/.test(key))
    return `+1555${String(Math.floor(1000000 + Math.random() * 8999999))}`;

  if (type === 'date' || /date|period/.test(key)) {
    if (/birth|dob/.test(key)) return birthDate();
    if (/end|due|target/.test(key)) return isoDate(30);
    return isoDate(0);
  }
  if (type === 'number') return el.getAttribute('min') ?? '1';
  if (/policy ?version|version/.test(key)) return `TEST-${isoDate(0).replaceAll('-', '')}`;
  if (/content|body|text|reason|note/.test(key) || type === 'textarea')
    return "Discussed with the patient at today's visit; follow up at the next appointment.";
  if (/title|summary|subject/.test(key)) return 'Follow-up review';
  if (/description|detail/.test(key)) return 'Routine follow-up agreed with the patient.';
  if (/organi[sz]ation/.test(key)) return 'Riverside Community Health';
  return undefined;
}

/** The field's visible label without the required star or "(optional)", for the summary toast. */
function fieldLabel(el: Element): string {
  const group = el.closest('[role="radiogroup"]');
  const labelledBy = (group ?? el).getAttribute('aria-labelledby');
  const text =
    (labelledBy && document.getElementById(labelledBy)?.textContent) ||
    (group && group.getAttribute('aria-label')) ||
    labelText(el) ||
    el.getAttribute('name') ||
    'Field';
  return text
    .replace(/\(optional\)|\*/gi, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function labelText(el: Element): string {
  const id = el.getAttribute('id');
  const byFor = id ? document.querySelector(`label[for="${CSS.escape(id)}"]`)?.textContent : null;
  return (
    byFor ?? el.getAttribute('aria-label') ?? el.closest('label')?.textContent ?? el.getAttribute('placeholder') ?? ''
  );
}

function setNativeValue(el: Control, value: string) {
  const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
  Object.getOwnPropertyDescriptor(proto, 'value')?.set?.call(el, value);
  el.dispatchEvent(new Event('input', { bubbles: true }));
  el.dispatchEvent(new Event('change', { bubbles: true }));
}

const visible = (el: Element) => {
  const r = el.getBoundingClientRect();
  return r.width > 0 && r.height > 0 && getComputedStyle(el).visibility !== 'hidden';
};

const nextFrame = () => new Promise((r) => setTimeout(r, 60));

/** Preferred option labels for selects; otherwise the first enabled option is used. */
const PREFERRED_OPTION = [/english/i, /^email$/i, /clinician/i];

/**
 * Opens a Radix Select with the keyboard (as a user would) and picks an option: `want` if the scenario names one
 * (replacing a default), otherwise a preferred or the first option, and only when nothing is chosen yet.
 */
async function fillRadixSelect(trigger: HTMLElement, want?: RegExp): Promise<boolean> {
  const empty = trigger.dataset.placeholder !== undefined; // Radix marks an empty trigger with data-placeholder
  if (want ? !empty && want.test(trigger.textContent?.trim() ?? '') : !empty) return false;
  trigger.focus();
  trigger.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
  await nextFrame();
  const options = [...document.querySelectorAll<HTMLElement>('[role="listbox"] [role="option"]')].filter(
    (o) => o.dataset.disabled === undefined,
  );
  if (!options.length) {
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    return false;
  }
  const text = (o: HTMLElement) => o.textContent?.trim() ?? '';
  const option = want
    ? options.find((o) => want.test(text(o)))
    : (PREFERRED_OPTION.map((re) => options.find((o) => re.test(text(o)))).find(Boolean) ?? options[0]);
  if (!option) {
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    return false;
  }
  option.focus();
  option.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
  await nextFrame();
  return true;
}

/**
 * The areas to fill: the top-most open dialog if there is one, otherwise the forms on the page. Controls outside a form
 * (list filters, search boxes) are left alone; a page without any form falls back to its main content.
 */
function scopes(exclude: Element | null): Element[] {
  const dialogs = [...document.querySelectorAll('[role="dialog"], [role="alertdialog"]')].filter(
    (d) => visible(d) && !exclude?.contains(d),
  );
  if (dialogs.length) return [dialogs.at(-1)!];
  const page = document.querySelector('main') ?? document.body;
  const forms = [...page.querySelectorAll('form')].filter((f) => visible(f) && !exclude?.contains(f));
  return forms.length ? forms : [page];
}

export interface FilledField {
  label: string;
  value: string;
}

export interface PrefillResult {
  /** What was filled, in page order, with the value that was put in. */
  fields: FilledField[];
  /** Set only when the form had an email field that was filled. */
  email?: string;
  /** Set only when the form had a password field that was filled. */
  password?: string;
}

interface Run {
  identity: TestIdentity;
  /** One scenario per form for the whole run, so a goal's text and its priority come from the same goal. */
  scenarios: Map<Element, Scenario>;
  fields: FilledField[];
  email?: string;
  password?: string;
}

/**
 * Fills empty fields only, so anything already typed is kept, with content that fits the form (see scenarios.ts).
 * Each prefill invents a new person, except on forms that act on an existing account (sign-in, verification, password
 * reset, granting a role), which reuse the last one an earlier prefill registered or invited.
 */
export async function prefillVisibleForm(exclude: Element | null): Promise<PrefillResult> {
  const roots = scopes(exclude);
  const scenarios = new Map(
    roots.map((root) => [root, scenarioFor(headingFor(root), (label) => selected(root, label))]),
  );
  const isSignIn = roots.some(
    (root) =>
      Boolean(root.querySelector('input[autocomplete="current-password"]')) &&
      !root.querySelector('input[autocomplete="new-password"]'),
  );
  const reuse = isSignIn || [...scenarios.values()].some((sc) => sc.reuseIdentity);
  const run: Run = { identity: (reuse ? currentIdentity() : null) ?? newIdentity(), scenarios, fields: [] };
  // Some fields only appear once another is chosen (e.g. a responsibility after a team member), so fill again until
  // a pass finds nothing new.
  for (let pass = 0; pass < 4; pass++) {
    const before = run.fields.length;
    for (const root of roots) await fillRoot(root, run, exclude);
    if (run.fields.length === before) break;
    await nextFrame();
  }
  if (run.email) rememberIdentity(run.identity);
  return { fields: run.fields, email: run.email, password: run.password };
}

/** The chosen option of the select labelled `label` in `root`, or '' if none is chosen. */
function selected(root: Element, label: RegExp): string {
  const trigger = [...root.querySelectorAll<HTMLElement>('button[role="combobox"]')].find((t) =>
    label.test(fieldLabel(t)),
  );
  return trigger && trigger.dataset.placeholder === undefined ? (trigger.textContent?.trim() ?? '') : '';
}

async function fillRoot(root: Element, run: Run, exclude: Element | null): Promise<void> {
  const scenario = run.scenarios.get(root)!;
  const record = (el: Element, value: string) => run.fields.push({ label: fieldLabel(el), value });
  const wanted = (el: Element) => scenario.choose?.find(([re]) => re.test(fieldLabel(el)))?.[1];

  // Choices first: some text depends on them (a consent document's text follows its type).
  // Radix selects render a combobox button; native <select>s are filled directly.
  for (const trigger of root.querySelectorAll<HTMLElement>('button[role="combobox"]')) {
    if (exclude?.contains(trigger) || trigger.hasAttribute('disabled') || !visible(trigger)) continue;
    if (await fillRadixSelect(trigger, wanted(trigger))) record(trigger, trigger.textContent?.trim() ?? '');
  }
  for (const select of root.querySelectorAll<HTMLSelectElement>('select:not([aria-hidden="true"])')) {
    if (select.disabled || select.value || !visible(select)) continue;
    const option = [...select.options].find((o) => o.value && !o.disabled);
    if (!option) continue;
    Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value')?.set?.call(select, option.value);
    select.dispatchEvent(new Event('change', { bubbles: true }));
    record(select, option.textContent?.trim() ?? option.value);
  }

  // Radio groups: the scenario's option if it names one, otherwise the first enabled option when none is chosen.
  const groups = new Map<string, HTMLInputElement[]>();
  for (const radio of root.querySelectorAll<HTMLInputElement>('input[type="radio"]')) {
    if (exclude?.contains(radio) || radio.disabled || !radio.name) continue;
    groups.set(radio.name, [...(groups.get(radio.name) ?? []), radio]);
  }
  const optionText = (r: HTMLInputElement) => labelText(r).replace(/\s+/g, ' ').trim() || r.value;
  for (const radios of groups.values()) {
    const want = wanted(radios[0]);
    const target = (want && radios.find((r) => want.test(optionText(r)))) || radios[0];
    if (want ? target.checked : radios.some((r) => r.checked)) continue;
    target.click();
    record(target, optionText(target));
  }

  const controls = [...root.querySelectorAll<Control>('input, textarea')].filter(
    (el) =>
      !exclude?.contains(el) &&
      !el.disabled &&
      !el.readOnly &&
      visible(el) &&
      !['hidden', 'checkbox', 'radio', 'file', 'submit', 'button'].includes((el as HTMLInputElement).type),
  );
  for (const el of controls) {
    if (el.value.trim()) continue;
    const value = valueFor(el, run.identity, scenario);
    if (value === undefined) continue;
    setNativeValue(el, value);
    if (value === TEST_PASSWORD && (el as HTMLInputElement).type === 'password') run.password = value;
    if (value === run.identity.email) run.email = value;
    record(el, value);
  }

  // Only tick boxes that a form needs to proceed (terms, acknowledgements); optional choices stay the user's call.
  for (const box of root.querySelectorAll<HTMLElement>(
    '[role="checkbox"][aria-checked="false"], input[type="checkbox"]',
  )) {
    if (exclude?.contains(box) || !visible(box)) continue;
    if (box instanceof HTMLInputElement && box.checked) continue;
    if (!/accept|agree|terms|confirm|acknowledge/i.test(labelText(box))) continue;
    box.click();
    record(box, 'Checked');
  }
}
