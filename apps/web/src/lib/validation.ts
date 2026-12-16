import Joi from 'joi';

/** Frontend validation mirrors the API's rules for fast feedback. The API remains the authority. */
export const emailField = Joi.string()
  .trim()
  .email({ tlds: false })
  .max(254)
  .required()
  .messages({ 'string.empty': 'Enter your email address', 'string.email': 'Enter a valid email address' });

export const newPasswordField = Joi.string()
  .min(12)
  .max(128)
  .pattern(/[A-Za-z]/, 'letter')
  .pattern(/[0-9]/, 'digit')
  .required()
  .messages({
    'string.empty': 'Enter a password',
    'string.min': 'Use at least 12 characters',
    'string.max': 'Use at most 128 characters',
    'string.pattern.name': 'Include at least one {#name}',
  });

export const confirmPasswordField = (ref = 'password') =>
  Joi.any()
    .valid(Joi.ref(ref))
    .required()
    .messages({ 'any.only': 'Passwords do not match', 'any.required': 'Confirm your password' });

export const requiredText = (label: string, max = 120) =>
  Joi.string()
    .trim()
    .min(1)
    .max(max)
    .required()
    .messages({ 'string.empty': `Enter ${label}`, 'string.max': `Use at most ${max} characters` });
