/**
 * Form Analysis Route (/analyze-form)
 * Owner: Ivan (Backend Engineer)
 *
 * Contract-compliant implementation returning AnalyzeFormResponse:
 * {
 *   fields: [{ id, explanation, explanationLocal, example, sourceDocument }],
 *   requiredDocuments: [{ name, why }]
 * }
 */

const express = require('express');
const router = express.Router();

const REQUIRED_DOCUMENTS = [
  {
    name: 'Aadhaar Card',
    why: 'Verifies student identity and last 4 digits for Direct Benefit Transfer (DBT) verification.'
  },
  {
    name: 'Income Certificate',
    why: 'Verifies eligibility within government scholarship annual family income thresholds.'
  },
  {
    name: 'Marksheet',
    why: 'Verifies qualifying examination marks, percentage, and academic eligibility.'
  }
];

const STUB_FIELD_TEMPLATES = {
  full_name: {
    explanation: 'Your official full name as printed on your government photo ID.',
    kn: 'ನಿಮ್ಮ ಸರ್ಕಾರಿ ಗುರುತಿನ ಚೀಟಿಯಲ್ಲಿರುವಂತೆ ನಿಮ್ಮ ಅಧಿಕೃತ ಪೂರ್ಣ ಹೆಸರು.',
    hi: 'आपके सरकारी पहचान पत्र में दर्ज आपका आधिकारिक पूरा नाम।',
    example: 'SAMPLE: Priya Ramesh Patil',
    sourceDocument: 'Aadhaar Card'
  },
  aadhaar_number: {
    explanation: 'Your 12-digit unique Aadhaar identification number issued by UIDAI (FormFlow stores only the last 4 digits).',
    kn: 'UIDAI ನೀಡಿದ ನಿಮ್ಮ 12 ಅಂಕಿಯ ಅನನ್ಯ ಆಧಾರ್ ಗುರುತಿನ ಸಂಖ್ಯೆ (ಕೊನೆಯ 4 ಅಂಕಿಗಳು ಮಾತ್ರ ಉಳಿಯುತ್ತವೆ).',
    hi: 'UIDAI द्वारा जारी आपका 12 अंकों का विशिष्ट आधार नंबर (केवल अंतिम 4 अंक सुरक्षित रखे जाते हैं)।',
    example: 'SAMPLE: 0000 0000 9012',
    sourceDocument: 'Aadhaar Card'
  },
  annual_income: {
    explanation: 'Total gross annual family income from all revenue sources.',
    kn: 'ಎಲ್ಲಾ ಮೂಲಗಳಿಂದ ಕುಟುಂಬದ ಒಟ್ಟು ವಾರ್ಷಿಕ ಆದಾಯ.',
    hi: 'सभी स्रोतों से परिवार की कुल वार्षिक आय।',
    example: 'SAMPLE: 150000',
    sourceDocument: 'Income Certificate'
  },
  tenth_marks_percentage: {
    explanation: 'Aggregate percentage marks obtained in the Class 10 / SSLC examination.',
    kn: '10ನೇ ತರಗತಿ ಅಥವಾ SSLC ಬೋರ್ಡ್ ಪರೀಕ್ಷೆಯಲ್ಲಿ ಪಡೆದ ಒಟ್ಟು ಶೇಕಡಾವಾರು ಅಂಕಗಳು.',
    hi: 'कक्षा 10 / SSLC परीक्षा में प्राप्त कुल प्रतिशत अंक।',
    example: 'SAMPLE: 88.50',
    sourceDocument: 'Marksheet'
  }
};

function buildStubField(id, label, lang) {
  const template = STUB_FIELD_TEMPLATES[id];
  if (template) {
    return {
      id,
      explanation: template.explanation,
      explanationLocal: lang === 'kn' ? template.kn : lang === 'hi' ? template.hi : '',
      example: template.example,
      sourceDocument: template.sourceDocument
    };
  }

  const displayLabel = label || id;
  return {
    id,
    explanation: `Please enter the required information for ${displayLabel}.`,
    explanationLocal: lang === 'hi'
      ? `कृपया ${displayLabel} के लिए आवश्यक जानकारी दर्ज करें।`
      : lang === 'kn'
      ? `${displayLabel} ಗಾಗಿ ಅಗತ್ಯ ಮಾಹಿತಿಯನ್ನು ನಮೂದಿಸಿ.`
      : '',
    example: `SAMPLE: ${displayLabel} sample value`,
    sourceDocument: 'General Document'
  };
}

/**
 * POST /analyze-form
 * Returns contract-compliant AnalyzeFormResponse.
 */
router.post('/analyze-form', (req, res) => {
  const body = req.body || {};
  const lang = body.language || 'en';

  if (!['en', 'kn', 'hi'].includes(lang)) {
    return res.status(400).json({
      success: false,
      error: {
        code: 'INVALID_PAYLOAD',
        message: 'Unsupported language. Allowed values: en, kn, hi.'
      }
    });
  }

  if (body.fields !== undefined && !Array.isArray(body.fields)) {
    return res.status(400).json({
      success: false,
      error: {
        code: 'INVALID_PAYLOAD',
        message: 'fields must be an array.'
      }
    });
  }

  const requestedFields = Array.isArray(body.fields) ? body.fields.slice(0, 100) : [];

  const fields = requestedFields.length > 0
    ? requestedFields.map((field) => buildStubField(String(field.id || '').slice(0, 64), String(field.label || '').slice(0, 200), lang))
    : Object.keys(STUB_FIELD_TEMPLATES).map((id) => buildStubField(id, id, lang));

  return res.status(200).json({
    fields,
    requiredDocuments: REQUIRED_DOCUMENTS
  });
});

module.exports = router;
