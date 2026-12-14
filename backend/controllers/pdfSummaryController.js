import PdfSummary from "../models/PdfSummary.js";
import { extractPdfText } from "../services/pdfService.js";
import { generateAIResponse } from "../services/groqService.js";

/*
==================================================
CLEAN AI JSON RESPONSE
==================================================
*/

const cleanAIJson = (response) => {
  let text = response?.trim() || "";

  text = text
    .replace(/^```json\s*/i, "")
    .replace(/^```\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();

  return text;
};

/*
==================================================
PARSE AI RESPONSE
==================================================
*/

const parseAIResponse = (response) => {
  try {
    const cleaned = cleanAIJson(response);

    const parsed = JSON.parse(cleaned);

    return {
      summary:
        typeof parsed.summary === "string"
          ? parsed.summary
          : "",

      importantPoints:
        Array.isArray(parsed.importantPoints)
          ? parsed.importantPoints
              .filter((item) => typeof item === "string")
              .slice(0, 20)
          : [],

      keyTopics:
        Array.isArray(parsed.keyTopics)
          ? parsed.keyTopics
              .filter((item) => typeof item === "string")
              .slice(0, 15)
          : [],
    };
  } catch (error) {
    console.error(
      "AI JSON Parse Error:",
      error.message
    );

    return {
      summary: response || "Summary unavailable.",
      importantPoints: [],
      keyTopics: [],
    };
  }
};

/*
==================================================
UPLOAD + SUMMARIZE PDF
==================================================
*/

export const uploadAndSummarizePdf = async (
  req,
  res
) => {
  let pdfRecord = null;

  try {
    const userId = req.user.uid;

    if (!req.file) {
      return res.status(400).json({
        success: false,
        message: "Please upload a PDF file.",
      });
    }

    /*
    ----------------------------------------------
    Validate file
    ----------------------------------------------
    */

    if (
      req.file.mimetype !==
      "application/pdf"
    ) {
      return res.status(400).json({
        success: false,
        message: "Only PDF files are allowed.",
      });
    }

    /*
    ----------------------------------------------
    Create processing record
    ----------------------------------------------
    */

    pdfRecord = await PdfSummary.create({
      userId,
      originalName: req.file.originalname,
      fileSize: req.file.size,
      status: "processing",
    });

    console.log(
      "======================================"
    );

    console.log(
      "PDF UPLOAD STARTED"
    );

    console.log(
      "PDF ID:",
      pdfRecord._id.toString()
    );

    console.log(
      "File:",
      req.file.originalname
    );

    /*
    ----------------------------------------------
    Extract PDF text
    ----------------------------------------------
    */

    const extracted =
      await extractPdfText(
        req.file.buffer
      );

    const pdfText = extracted.text;

    const pages = extracted.pages;

    pdfRecord.pages = pages;

    console.log(
      "PDF Pages:",
      pages
    );

    console.log(
      "Extracted characters:",
      pdfText.length
    );

    /*
    ----------------------------------------------
    Limit text sent to AI
    ----------------------------------------------
    */

    const maxCharacters = 50000;

    const limitedText =
      pdfText.length > maxCharacters
        ? pdfText.slice(0, maxCharacters)
        : pdfText;

    /*
    ----------------------------------------------
    AI PROMPT
    ----------------------------------------------
    */

    const aiMessages = [
      {
        role: "user",
        content: `
You are the AI PDF Study Assistant for AI StudyMate.

Analyze the following PDF content carefully.

Your job is to help a student understand the document.

Return ONLY valid JSON.

Required JSON format:

{
  "summary": "A clear and easy-to-understand summary of the PDF.",
  "importantPoints": [
    "Important point 1",
    "Important point 2",
    "Important point 3"
  ],
  "keyTopics": [
    "Topic 1",
    "Topic 2",
    "Topic 3"
  ]
}

Rules:

1. Write the summary in simple student-friendly language.
2. Identify the most important concepts.
3. Include important definitions when present.
4. Include important formulas when present.
5. Include important examples when present.
6. Include important exam-oriented points.
7. Do not invent information that is not present in the PDF.
8. Keep importantPoints focused and useful.
9. Keep keyTopics short.
10. Return valid JSON only.

PDF CONTENT:

${limitedText}
`,
      },
    ];

    /*
    ----------------------------------------------
    Generate AI response
    ----------------------------------------------
    */

    const aiResponse =
      await generateAIResponse(
        aiMessages
      );

    console.log(
      "AI PDF SUMMARY GENERATED"
    );

    /*
    ----------------------------------------------
    Parse AI result
    ----------------------------------------------
    */

    const result =
      parseAIResponse(aiResponse);

    /*
    ----------------------------------------------
    Update MongoDB
    ----------------------------------------------
    */

    pdfRecord.summary =
      result.summary;

    pdfRecord.importantPoints =
      result.importantPoints;

    pdfRecord.keyTopics =
      result.keyTopics;

    pdfRecord.status =
      "completed";

    pdfRecord.errorMessage = "";

    await pdfRecord.save();

    console.log(
      "PDF SUMMARY SAVED SUCCESSFULLY"
    );

    console.log(
      "PDF ID:",
      pdfRecord._id.toString()
    );

    console.log(
      "======================================"
    );

    return res.status(201).json({
      success: true,
      message:
        "PDF uploaded and summarized successfully.",

      pdf: {
        id: pdfRecord._id,
        originalName:
          pdfRecord.originalName,
        fileSize:
          pdfRecord.fileSize,
        pages:
          pdfRecord.pages,
        status:
          pdfRecord.status,
        summary:
          pdfRecord.summary,
        importantPoints:
          pdfRecord.importantPoints,
        keyTopics:
          pdfRecord.keyTopics,
        createdAt:
          pdfRecord.createdAt,
        updatedAt:
          pdfRecord.updatedAt,
      },
    });
  } catch (error) {
    console.error(
      "PDF Summary Error:",
      error
    );

    /*
    ----------------------------------------------
    Mark failed in MongoDB
    ----------------------------------------------
    */

    if (pdfRecord) {
      try {
        pdfRecord.status = "failed";

        pdfRecord.errorMessage =
          error.message ||
          "PDF processing failed.";

        await pdfRecord.save();
      } catch (saveError) {
        console.error(
          "Failed to update PDF error status:",
          saveError.message
        );
      }
    }

    return res.status(500).json({
      success: false,
      message:
        error.message ||
        "Failed to process PDF.",
    });
  }
};

/*
==================================================
GET USER PDFS
==================================================
*/

export const getPdfSummaries = async (
  req,
  res
) => {
  try {
    const userId = req.user.uid;

    const pdfs =
      await PdfSummary.find({
        userId,
      })
        .sort({
          createdAt: -1,
        })
        .lean();

    return res.status(200).json({
      success: true,
      pdfs,
    });
  } catch (error) {
    console.error(
      "Get PDF Summaries Error:",
      error
    );

    return res.status(500).json({
      success: false,
      message:
        "Failed to load PDF summaries.",
    });
  }
};

/*
==================================================
GET PDF STATISTICS
==================================================
*/

export const getPdfStats = async (
  req,
  res
) => {
  try {
    const userId = req.user.uid;

    const totalPdfs =
      await PdfSummary.countDocuments({
        userId,
      });

    const summarized =
      await PdfSummary.countDocuments({
        userId,
        status: "completed",
      });

    const processing =
      await PdfSummary.countDocuments({
        userId,
        status: "processing",
      });

    const result =
      await PdfSummary.aggregate([
        {
          $match: {
            userId,
            status: "completed",
          },
        },
        {
          $group: {
            _id: null,
            totalPages: {
              $sum: "$pages",
            },
          },
        },
      ]);

    const pagesStudied =
      result.length > 0
        ? result[0].totalPages
        : 0;

    return res.status(200).json({
      success: true,
      stats: {
        totalPdfs,
        summarized,
        processing,
        pagesStudied,
      },
    });
  } catch (error) {
    console.error(
      "Get PDF Stats Error:",
      error
    );

    return res.status(500).json({
      success: false,
      message:
        "Failed to load PDF statistics.",
    });
  }
};

/*
==================================================
GET SINGLE PDF
==================================================
*/

export const getPdfSummary = async (
  req,
  res
) => {
  try {
    const userId = req.user.uid;

    const { pdfId } = req.params;

    const pdf =
      await PdfSummary.findOne({
        _id: pdfId,
        userId,
      });

    if (!pdf) {
      return res.status(404).json({
        success: false,
        message: "PDF not found.",
      });
    }

    return res.status(200).json({
      success: true,
      pdf,
    });
  } catch (error) {
    console.error(
      "Get PDF Error:",
      error
    );

    return res.status(500).json({
      success: false,
      message:
        "Failed to load PDF.",
    });
  }
};

/*
==================================================
DELETE PDF
==================================================
*/

export const deletePdfSummary = async (
  req,
  res
) => {
  try {
    const userId = req.user.uid;

    const { pdfId } = req.params;

    const deleted =
      await PdfSummary.findOneAndDelete({
        _id: pdfId,
        userId,
      });

    if (!deleted) {
      return res.status(404).json({
        success: false,
        message: "PDF not found.",
      });
    }

    return res.status(200).json({
      success: true,
      message:
        "PDF deleted successfully.",
    });
  } catch (error) {
    console.error(
      "Delete PDF Error:",
      error
    );

    return res.status(500).json({
      success: false,
      message:
        "Failed to delete PDF.",
    });
  }
};