import Joi from 'joi';

export const uuid = Joi.string().guid({ version: ['uuidv4', 'uuidv7'] });
export const uuidParam = uuid.required();

/** Normalised email: trimmed, lower-cased, length-bounded. */
export const email = Joi.string().trim().lowercase().email({ tlds: false }).max(254);

/** Password input bounds: long enough to be meaningful, short enough to avoid hashing-cost abuse. */
export const PASSWORD_MIN = 12;
export const PASSWORD_MAX = 128;
export const password = Joi.string()
  .min(PASSWORD_MIN)
  .max(PASSWORD_MAX)
  .pattern(/[A-Za-z]/, 'letter')
  .pattern(/[0-9]/, 'digit');

export const otpCode = Joi.string().pattern(/^\d{6}$/);
export const opaqueToken = Joi.string()
  .pattern(/^[A-Za-z0-9_-]{32,128}$/)
  .required();

export const personName = Joi.string().trim().min(1).max(120);

export interface PageQuery {
  page: number;
  pageSize: number;
}
export const pageQueryKeys = {
  page: Joi.number().integer().min(1).max(10_000).default(1),
  pageSize: Joi.number().integer().min(1).max(100).default(20),
};
export const pageQuery = Joi.object<PageQuery>(pageQueryKeys);

export interface Page<T> {
  items: T[];
  page: number;
  pageSize: number;
  total: number;
}
