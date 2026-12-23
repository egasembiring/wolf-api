const createHttpError = (message) =>
  Object.assign(new Error(message), { statusCode: 400 });

export default {
  name: "qrcode",
  category: "maker",
  description: "Create a QR code image URL through goQR",
  method: ["GET"],
  params: {
    text: { type: "string", required: true, description: "Text or URL to encode" },
    size: { type: "number", min: 100, max: 1000, default: 300 }
  },
  execute: async (_req, _res, { input }) => {
    if (Buffer.byteLength(input.text, "utf8") > 2000) {
      throw createHttpError("Parameter 'text' must be 2000 bytes or fewer");
    }

    const imageUrl = new URL("https://api.qrserver.com/v1/create-qr-code/");
    imageUrl.searchParams.set("data", input.text);
    imageUrl.searchParams.set("size", `${input.size}x${input.size}`);

    return {
      image_url: imageUrl.toString(),
      source: "goQR"
    };
  }
};
