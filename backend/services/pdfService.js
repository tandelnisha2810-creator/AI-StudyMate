import { PDFParse } from "pdf-parse";

// ==========================================
// EXTRACT PDF TEXT
// ==========================================

export const extractPdfText = async (buffer) => {
  let parser = null;

  try {
    if (!buffer) {
      throw new Error(
        "PDF file buffer is missing."
      );
    }

    console.log(
      "Starting PDF text extraction..."
    );

    // ==========================================
    // CREATE PDF PARSER
    // ==========================================

    parser = new PDFParse({
      data: buffer,
    });

    // ==========================================
    // EXTRACT TEXT
    // ==========================================

    const result = await parser.getText();

    const text =
      result?.text?.trim() || "";

    const pages =
      Number(result?.total) || 0;

    console.log(
      "PDF text extraction completed."
    );

    console.log(
      "Pages:",
      pages
    );

    console.log(
      "Characters:",
      text.length
    );

    // ==========================================
    // CHECK TEXT
    // ==========================================

    if (!text) {
      throw new Error(
        "No readable text found in this PDF."
      );
    }

    return {
      text,
      pages,
    };

  } catch (error) {

    console.error(
      "PDF Text Extraction Error:",
      error.message
    );

    throw new Error(
      error.message ||
        "Failed to extract text from PDF."
    );

  } finally {

    // ==========================================
    // RELEASE PDF PARSER MEMORY
    // ==========================================

    if (parser) {
      try {
        await parser.destroy();
      } catch (destroyError) {
        console.error(
          "PDF Parser Cleanup Error:",
          destroyError.message
        );
      }
    }
  }
};