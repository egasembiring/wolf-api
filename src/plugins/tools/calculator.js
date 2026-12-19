const createHttpError = (message) =>
  Object.assign(new Error(message), { statusCode: 400 });

const OPERATIONS = {
  add: (left, right) => left + right,
  subtract: (left, right) => left - right,
  multiply: (left, right) => left * right,
  divide: (left, right) => left / right,
  modulo: (left, right) => left % right,
  power: (left, right) => left ** right
};

export default {
  name: "calculator",
  category: "tools",
  description: "Calculate one safe numeric operation without evaluating code",
  method: ["GET"],
  params: {
    left: { type: "number", required: true },
    right: { type: "number", required: true },
    operation: {
      type: "string",
      required: true,
      enum: ["add", "subtract", "multiply", "divide", "modulo", "power"]
    }
  },
  execute: async (_req, _res, { input }) => {
    if (
      ["divide", "modulo"].includes(input.operation) &&
      input.right === 0
    ) {
      throw createHttpError("Division by zero is not allowed");
    }

    const result = OPERATIONS[input.operation](input.left, input.right);
    if (!Number.isFinite(result)) {
      throw createHttpError("The operation produced an unsupported result");
    }

    return { operation: input.operation, result };
  }
};
