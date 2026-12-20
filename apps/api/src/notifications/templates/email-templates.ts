import type { EmailMessage } from '../providers/email-provider';

/**
 * Email templates. Rules: subjects never contain names or clinical information; bodies contain the minimum needed
 * for the action. Templates are pure functions so they are trivially testable and separate from business logic.
 */
type Rendered = Omit<EmailMessage, 'to'>;

const escape = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

function layout(heading: string, paragraphs: string[], action?: { label: string; url: string }): string {
  const body = paragraphs.map((p) => `<p style="margin:0 0 16px">${escape(p)}</p>`).join('');
  const button = action
    ? `<p><a href="${escape(action.url)}" style="background:#0f766e;color:#fff;padding:10px 18px;border-radius:6px;text-decoration:none;display:inline-block">${escape(action.label)}</a></p>`
    : '';
  return `<!doctype html><html><body style="font-family:system-ui,sans-serif;color:#1e293b;max-width:560px;margin:auto;padding:24px">
<h1 style="font-size:20px;color:#0f172a">${escape(heading)}</h1>${body}${button}
<p style="font-size:12px;color:#64748b;margin-top:32px">CareNexus — Connected Patients. Coordinated Care.<br>This message was sent automatically; please do not reply.</p>
</body></html>`;
}

export const EmailTemplates = {
  verificationCode(code: string, ttlMinutes: number): Rendered {
    const lines = [
      `Your CareNexus verification code is ${code}.`,
      `It expires in ${ttlMinutes} minutes and can be used once.`,
      'If you did not request this, you can ignore this email.',
    ];
    return {
      subject: 'Your CareNexus verification code',
      text: lines.join('\n\n'),
      html: layout('Verify your email', lines),
    };
  },

  passwordReset(url: string, ttlMinutes: number): Rendered {
    const lines = [
      'We received a request to reset your CareNexus password.',
      `The link below expires in ${ttlMinutes} minutes and can be used once.`,
      'If you did not request a reset, you can ignore this email; your password will not change.',
    ];
    return {
      subject: 'Reset your CareNexus password',
      text: `${lines.join('\n\n')}\n\n${url}`,
      html: layout('Reset your password', lines, { label: 'Choose a new password', url }),
    };
  },

  passwordChanged(): Rendered {
    const lines = [
      'The password for your CareNexus account was just changed and other sessions were signed out.',
      'If this was not you, reset your password immediately and contact your care organization.',
    ];
    return {
      subject: 'Your CareNexus password was changed',
      text: lines.join('\n\n'),
      html: layout('Password changed', lines),
    };
  },

  invitation(url: string, organizationName: string, ttlHours: number): Rendered {
    const lines = [
      `${organizationName} has invited you to join CareNexus to coordinate your care.`,
      `The invitation link expires in ${ttlHours} hours and can be used once.`,
    ];
    return {
      subject: 'You are invited to CareNexus',
      text: `${lines.join('\n\n')}\n\n${url}`,
      html: layout('You are invited', lines, { label: 'Accept invitation', url }),
    };
  },

  staffInvitation(url: string, organizationName: string, role: 'CLINICIAN', ttlHours: number): Rendered {
    const roleLabel = { CLINICIAN: 'a clinician' }[role];
    const lines = [
      `${organizationName} has invited you to join its CareNexus workspace as ${roleLabel}.`,
      `The invitation link expires in ${ttlHours} hours and can be used once.`,
    ];
    return {
      subject: `You are invited to join ${organizationName} on CareNexus`,
      text: `${lines.join('\n\n')}\n\n${url}`,
      html: layout('You are invited', lines, { label: 'Accept invitation', url }),
    };
  },

  /** Generic in-app notification mirror: no clinical content, only a prompt to sign in. */
  accountUpdate(headline: string, portalUrl: string): Rendered {
    const lines = [headline, 'Sign in to CareNexus to see the details.'];
    return {
      subject: 'You have an update in CareNexus',
      text: `${lines.join('\n\n')}\n\n${portalUrl}`,
      html: layout('You have an update', lines, { label: 'Open CareNexus', url: portalUrl }),
    };
  },
};
