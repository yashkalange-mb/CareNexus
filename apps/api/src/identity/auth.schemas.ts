import Joi from 'joi';
import { email, opaqueToken, otpCode, password, personName } from '../common/validation/common.schemas';

export const CURRENT_TERMS_VERSION = '2026-10';

export interface RegisterInput {
  fullName: string;
  email: string;
  password: string;
  acceptTerms: true;
}
export const registerSchema = Joi.object<RegisterInput>({
  fullName: personName.required(),
  email: email.required(),
  password: password.required(),
  acceptTerms: Joi.boolean().valid(true).required(),
});

export interface VerifyEmailInput {
  email: string;
  code: string;
}
export const verifyEmailSchema = Joi.object<VerifyEmailInput>({ email: email.required(), code: otpCode.required() });

export interface EmailOnlyInput {
  email: string;
}
export const emailOnlySchema = Joi.object<EmailOnlyInput>({ email: email.required() });

export interface LoginInput {
  email: string;
  password: string;
}
// Login accepts any password up to the maximum length: policy is enforced at registration, not at sign-in.
export const loginSchema = Joi.object<LoginInput>({
  email: email.required(),
  password: Joi.string().min(1).max(128).required(),
});

export interface ResetPasswordInput {
  token: string;
  newPassword: string;
}
export const resetPasswordSchema = Joi.object<ResetPasswordInput>({
  token: opaqueToken,
  newPassword: password.required(),
});

export interface ChangePasswordInput {
  currentPassword: string;
  newPassword: string;
}
export const changePasswordSchema = Joi.object<ChangePasswordInput>({
  currentPassword: Joi.string().min(1).max(128).required(),
  newPassword: password.required().invalid(Joi.ref('currentPassword')),
});
