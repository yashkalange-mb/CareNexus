/**
 * Realistic, internally consistent test content for each CareNexus form, so prefilled records read like real ones and
 * pass validation. Everything here is invented; none of it describes a real person.
 *
 * A form is recognised by its dialog title or page heading. Each scenario says which text to put in which field
 * (matched against the field's name and label) and which option to pick in selects and radio groups, overriding a
 * default where the content needs it (a care-team task is assigned to the care team, not the patient).
 */

export type Rule<T> = [field: RegExp, value: T];

export interface Scenario {
  /** Text values, matched against "<name> <label>" of the field. A function is read when the field is filled. */
  text: Array<Rule<string | (() => string)>>;
  /** Options to pick in selects and radio groups, by field label; replaces a default value. */
  choose?: Array<Rule<RegExp>>;
  /** Fill email fields with the last test account (it exists) rather than a new one. */
  reuseIdentity?: boolean;
}

interface GoalSeed {
  text: string;
  priority: 'High' | 'Medium' | 'Low';
  inDays: number;
}
interface TaskSeed {
  text: string;
  owner: 'Patient' | 'Care team';
  priority: 'Routine' | 'Urgent';
  inDays: number;
}
interface Condition {
  match: RegExp;
  title: string;
  description: string;
  weeks: number;
  goals: GoalSeed[];
  tasks: TaskSeed[];
}

const CONDITIONS: Condition[] = [
  {
    match: /diabet|glucose|hba1c|metformin/i,
    title: 'Type 2 diabetes management',
    description:
      'Twelve-week plan to improve blood glucose control through medication adherence, home glucose monitoring, a balanced diet and regular activity. Progress is reviewed at each follow-up visit.',
    weeks: 12,
    goals: [
      { text: 'Lower HbA1c to below 7.0% by the 12-week lab review', priority: 'High', inDays: 84 },
      { text: 'Keep fasting glucose between 80 and 130 mg/dL on most mornings', priority: 'Medium', inDays: 42 },
      { text: 'Walk for 30 minutes on at least five days a week', priority: 'Medium', inDays: 28 },
    ],
    tasks: [
      {
        text: 'Check fasting blood glucose each morning and log the reading',
        owner: 'Patient',
        priority: 'Routine',
        inDays: 7,
      },
      {
        text: 'Take metformin 500 mg with breakfast and dinner as prescribed',
        owner: 'Patient',
        priority: 'Routine',
        inDays: 7,
      },
      { text: 'Refer to a dietitian for a meal-planning session', owner: 'Care team', priority: 'Routine', inDays: 14 },
      {
        text: 'Order HbA1c and kidney function labs before the 12-week review',
        owner: 'Care team',
        priority: 'Routine',
        inDays: 77,
      },
    ],
  },
  {
    match: /blood pressure|hypertension|mmhg/i,
    title: 'Blood pressure control',
    description:
      'Ten-week plan to bring blood pressure into the target range with twice-daily home monitoring, lower salt intake and a medication review after four weeks.',
    weeks: 10,
    goals: [
      { text: 'Average home blood pressure below 130/80 mmHg', priority: 'High', inDays: 56 },
      { text: 'Keep sodium intake under 2 g a day', priority: 'Medium', inDays: 28 },
      { text: 'Take blood pressure medication every day with no missed doses', priority: 'Medium', inDays: 21 },
    ],
    tasks: [
      {
        text: 'Measure blood pressure morning and evening and record both readings',
        owner: 'Patient',
        priority: 'Routine',
        inDays: 7,
      },
      {
        text: 'Bring the blood pressure log to the next appointment',
        owner: 'Patient',
        priority: 'Routine',
        inDays: 14,
      },
      {
        text: 'Review home readings and adjust medication if needed',
        owner: 'Care team',
        priority: 'Routine',
        inDays: 28,
      },
      {
        text: 'Order a basic metabolic panel to check potassium and kidney function',
        owner: 'Care team',
        priority: 'Routine',
        inDays: 10,
      },
    ],
  },
  {
    match: /knee|rehabilitation|physiotherap|wound/i,
    title: 'Post-operative knee rehabilitation',
    description:
      'Eight-week recovery plan after total knee replacement covering physiotherapy, pain control, wound care and a gradual return to daily activities.',
    weeks: 8,
    goals: [
      { text: 'Bend the operated knee to at least 110 degrees', priority: 'High', inDays: 42 },
      { text: 'Walk 400 metres without a walking aid', priority: 'Medium', inDays: 49 },
      { text: 'Keep pain at 3 out of 10 or lower during exercises', priority: 'Medium', inDays: 21 },
    ],
    tasks: [
      { text: 'Do the prescribed knee exercises three times a day', owner: 'Patient', priority: 'Routine', inDays: 7 },
      {
        text: 'Check the wound daily and report redness, swelling or discharge',
        owner: 'Patient',
        priority: 'Urgent',
        inDays: 3,
      },
      { text: 'Book twice-weekly physiotherapy sessions', owner: 'Care team', priority: 'Routine', inDays: 5 },
      { text: 'Remove sutures and review wound healing', owner: 'Care team', priority: 'Routine', inDays: 14 },
    ],
  },
  {
    match: /heart failure|fluid|diuretic|dry weight/i,
    title: 'Heart failure self-care',
    description:
      'Twelve-week plan to prevent fluid build-up and readmission through daily weight checks, fluid and salt limits, and close medication management.',
    weeks: 12,
    goals: [
      { text: 'No unplanned hospital admissions during the plan', priority: 'High', inDays: 84 },
      { text: 'Keep weight within 1 kg of the agreed dry weight', priority: 'High', inDays: 28 },
      { text: 'Limit fluid intake to 1.5 litres a day', priority: 'Medium', inDays: 14 },
    ],
    tasks: [
      {
        text: 'Weigh yourself every morning before breakfast and log it',
        owner: 'Patient',
        priority: 'Routine',
        inDays: 7,
      },
      {
        text: 'Call the care team if weight rises by more than 2 kg in 3 days',
        owner: 'Patient',
        priority: 'Urgent',
        inDays: 3,
      },
      { text: 'Review the diuretic dose against the weight log', owner: 'Care team', priority: 'Routine', inDays: 14 },
      {
        text: 'Arrange an echocardiogram before the 12-week review',
        owner: 'Care team',
        priority: 'Routine',
        inDays: 70,
      },
    ],
  },
  {
    match: /asthma|inhaler|peak flow/i,
    title: 'Asthma control plan',
    description:
      'Eight-week plan to reduce symptoms and reliever use through correct inhaler technique, trigger avoidance and a written asthma action plan.',
    weeks: 8,
    goals: [
      { text: 'Use the reliever inhaler no more than twice a week', priority: 'High', inDays: 42 },
      { text: 'Score 20 or more on the Asthma Control Test', priority: 'Medium', inDays: 56 },
      { text: 'No night-time waking from asthma symptoms', priority: 'Medium', inDays: 28 },
    ],
    tasks: [
      {
        text: 'Take the preventer inhaler morning and evening, even when well',
        owner: 'Patient',
        priority: 'Routine',
        inDays: 7,
      },
      { text: 'Record peak flow each morning in the asthma diary', owner: 'Patient', priority: 'Routine', inDays: 7 },
      { text: 'Give the patient a written asthma action plan', owner: 'Care team', priority: 'Urgent', inDays: 3 },
      { text: 'Check inhaler technique at the next visit', owner: 'Care team', priority: 'Routine', inDays: 14 },
    ],
  },
];

const CONSENT_TEXT: Array<{ match: RegExp; title: string; content: string }> = [
  {
    match: /treatment/i,
    title: 'Consent to treatment and care coordination',
    content:
      'I agree that my care team at this organization may assess, plan and coordinate my care, including creating a care plan with goals and tasks and sharing relevant information with the clinicians assigned to me. I understand I can ask questions at any time and withdraw this consent in the app; withdrawing stops new care-plan changes but keeps my existing record for continuity of care.',
  },
  {
    match: /privacy/i,
    title: 'How we use and protect your health information',
    content:
      'This notice explains what personal and health information we collect, why we need it, who can see it and how long we keep it. Only staff involved in your care can access your clinical record, every access is logged, and we never sell your information. You can ask for a copy of your information or request a correction by contacting your care coordinator.',
  },
  {
    match: /data sharing|sharing/i,
    title: 'Sharing your health information with partner providers',
    content:
      'With your permission, we may share the parts of your record needed for your care with partner providers such as laboratories, pharmacies and specialists. We share only what each provider needs, using secure standard formats. You can withdraw this consent at any time; information already shared stays with the provider under their own privacy obligations.',
  },
  {
    match: /communication/i,
    title: 'Appointment reminders and care updates',
    content:
      'I agree to receive appointment reminders, task reminders and care-plan updates by my preferred contact method (email, SMS or phone). Messages will not contain detailed clinical information. This consent is optional, does not affect my care, and I can change my preference or withdraw it at any time in the app.',
  },
];

const REASONS: Array<Rule<string>> = [
  [/approve identity/i, 'Name and date of birth match the invitation; phone number confirmed with the patient.'],
  [/request corrections/i, 'The date of birth does not match the invitation record. Please check it and submit again.'],
  [
    /reject identity/i,
    'Identity could not be confirmed: the submitted details do not match our records after two contact attempts.',
  ],
  [/withdraw consent/i, 'I would like to stop sharing my information for this purpose for now.'],
  [/end .*assignment/i, 'Care transferred to another clinician in the practice; handover completed.'],
  [/^\s*disable/i, 'Staff member is on extended leave; access suspended until they return.'],
  [/^\s*enable/i, 'Staff member has returned from leave; access restored.'],
  [/cancel/i, 'Patient decided not to continue onboarding at this time.'],
  [/assign a care team member/i, 'Ongoing chronic condition follow-up; patient asked to stay with this clinician.'],
];

const pick = <T>(list: readonly T[]) => list[Math.floor(Math.random() * list.length)];

const once = <T>(fn: () => T) => {
  let done = false;
  let value: T;
  return () => {
    if (!done) {
      value = fn();
      done = true;
    }
    return value;
  };
};

export const isoDate = (offsetDays: number) => {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

/** The condition the open care plan is about, judged from the page text; otherwise any. */
function conditionOnPage(): Condition {
  const text = document.querySelector('main')?.textContent ?? '';
  return CONDITIONS.find((c) => c.match.test(text) || text.includes(c.title)) ?? pick(CONDITIONS);
}

/** An item not already on the page, so a second goal or task is not a duplicate of the first. */
function unused<T extends { text: string }>(items: T[]): T {
  const text = document.querySelector('main')?.textContent ?? '';
  return pick(items.filter((i) => !text.includes(i.text))) ?? pick(items);
}

/** The title of the open dialog, or the page's headings when the form is on the page itself. */
export function headingFor(root: Element): string {
  if (root.matches('[role="dialog"], [role="alertdialog"]')) {
    return root.querySelector('h2, [data-slot="dialog-title"]')?.textContent?.trim() ?? '';
  }
  return [...document.querySelectorAll('main h1, main h2, h1')].map((h) => h.textContent?.trim()).join(' | ');
}

const REASON_FIELD = /reason|note/i;

/** Scenario for a form, from its heading. `selected` reads the chosen option of a select (for dependent text). */
export function scenarioFor(heading: string, selected: (label: RegExp) => string): Scenario {
  if (/new care plan/i.test(heading)) {
    const c = pick(CONDITIONS);
    return {
      text: [
        [/title/i, c.title],
        [/description/i, c.description],
        [/start|period ?start/i, isoDate(0)],
        [/end|period ?end/i, isoDate(c.weeks * 7)],
      ],
    };
  }
  if (/add a goal|edit goal/i.test(heading)) {
    const g = unused(conditionOnPage().goals);
    return {
      text: [
        [/goal|description/i, g.text],
        [/target/i, isoDate(g.inDays)],
      ],
      choose: [[/priority/i, new RegExp(`^${g.priority}`, 'i')]],
    };
  }
  if (/add a task|edit task/i.test(heading)) {
    const t = unused(conditionOnPage().tasks);
    return {
      text: [
        [/task|description/i, t.text],
        [/due/i, isoDate(t.inDays)],
      ],
      choose: [
        [/priority/i, new RegExp(`^${t.priority}`, 'i')],
        [/assigned|owner/i, new RegExp(`^${t.owner}`, 'i')],
      ],
    };
  }
  if (/consent document|new version|draft version/i.test(heading)) {
    // The document type is chosen first; title and text follow it. A new version of an existing document has no type
    // field, so its own title (shown on the page) decides.
    const doc = once(() => {
      const type = selected(/type/i) || document.querySelector('main')?.textContent || '';
      return CONSENT_TEXT.find((d) => d.match.test(type)) ?? pick(CONSENT_TEXT);
    });
    return {
      text: [
        [/policy ?version/i, `POC-${new Date().getFullYear()}.${2 + Math.floor(Math.random() * 8)}`],
        [/title/i, () => doc().title],
        [/content|document text/i, () => doc().content],
      ],
    };
  }
  if (/grant a role/i.test(heading)) {
    return { text: [], choose: [[/role/i, /clinician/i]], reuseIdentity: true };
  }
  if (/sign in|verify your email|reset your password|forgot/i.test(heading)) {
    return { text: [], reuseIdentity: true };
  }
  if (/assign a care team member/i.test(heading)) {
    return {
      text: [[REASON_FIELD, REASONS.find(([re]) => re.test(heading))![1]]],
      choose: [[/responsibility/i, /primary/i]],
    };
  }
  const reason = REASONS.find(([re]) => re.test(heading));
  if (reason) return { text: [[REASON_FIELD, reason[1]]] };
  return {
    text: [[REASON_FIELD, 'Reviewed with the care team; follow up at the next scheduled appointment.']],
    choose: [
      [/language/i, /^english/i],
      [/gender/i, pick([/^female/i, /^male/i])],
      [/contact|communication/i, /^email/i],
    ],
  };
}

/** A believable adult date of birth (ages 25 to 75). */
export function birthDate(): string {
  const year = new Date().getFullYear() - 25 - Math.floor(Math.random() * 50);
  const month = 1 + Math.floor(Math.random() * 12);
  const day = 1 + Math.floor(Math.random() * 28);
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}
