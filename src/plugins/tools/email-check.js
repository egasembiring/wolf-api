export default {
  name: "email-check",
  category: "tools",
  description: "Check basic email address syntax (not mailbox delivery)",
  method: ["GET", "POST"],
  params: {
    email: { type: "string", required: true, description: "Email address to check" }
  },
  execute: async (_req, _res, { input }) => {
    const email = input.email.trim();
    const valid =
      email.length <= 254 &&
      /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email);

    return {
      email,
      valid_syntax: valid,
      note: "Syntax only; mailbox existence and delivery are not checked."
    };
  }
};
