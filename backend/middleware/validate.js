const { body, validationResult } = require("express-validator");

const validate = (req, res, next) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({
      message: "Validation failed",
      errors: errors.array().map((error) => ({ field: error.path, msg: error.msg })),
    });
  }
  next();
};

const registerRules = [
  body("name").trim().notEmpty().withMessage("Name is required"),
  body("email").trim().isEmail().normalizeEmail().withMessage("Valid email required"),
  body("password").trim().isLength({ min: 6 }).withMessage("Password must be at least 6 characters"),
];

const loginRules = [
  body("email").trim().isEmail().normalizeEmail().withMessage("Valid email required"),
  body("password").trim().notEmpty().withMessage("Password is required"),
];

module.exports = { validate, registerRules, loginRules };
