const ApiError = require('./ApiError');

const OBJECT_ID_REGEX = /^[0-9a-fA-F]{24}$/;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

const isValidObjectId = (id) => typeof id === 'string' && OBJECT_ID_REGEX.test(id);

const validateObjectId = (id, label = 'id') => {
  if (!isValidObjectId(id)) {
    throw new ApiError(400, `Invalid ${label}: "${id}" is not a valid ID`);
  }
};

const isNonEmptyString = (value) => typeof value === 'string' && value.trim().length > 0;

const escapeRegex = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

module.exports = {
  EMAIL_REGEX,
  isValidObjectId,
  validateObjectId,
  isNonEmptyString,
  escapeRegex,
};
