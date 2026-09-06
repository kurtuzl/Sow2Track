// Health-assessment scoring — a direct port of the Figma Make prototype's
// `src/app/utils/assessmentUtils.ts` (`calculateAssessmentRisk`). The backend is
// the single source of truth for riskLevel / riskIndicators / recommendation so
// the values can never drift from the six observations they are derived from.

// The six checklist questions and their allowed answers, in prototype order.
const ASSESSMENT_FIELDS = {
  appetite: ["normal", "reduced", "no-appetite"],
  activityLevel: ["normal", "less-active", "very-inactive"],
  movement: ["normal", "difficulty-walking"],
  physicalCondition: ["no-concern", "swelling", "wound-or-injury"],
  behavior: ["normal", "unusual"],
  otherSigns: ["none", "unusual-discharge", "other-concern"],
};

const RECOMMENDATIONS = {
  low: "Sow appears to be in good condition. Continue regular care and ensure clean water is always available.",
  medium:
    "Continue monitoring the sow closely. Check her appetite and activity again during the next assessment. Inform the farm owner if the condition worsens.",
  high: "Immediate attention is needed. Inform the farm owner right away and consider consulting a veterinarian. Closely observe the sow and document any changes.",
};

// Mirrors the prototype's weighting exactly. `form` holds the six answer strings.
const calculateAssessmentRisk = (form) => {
  const indicators = [];
  let score = 0;

  if (form.appetite === "reduced") {
    score += 1;
    indicators.push("Reduced appetite");
  } else if (form.appetite === "no-appetite") {
    score += 2;
    indicators.push("No appetite");
  }

  if (form.activityLevel === "less-active") {
    score += 1;
    indicators.push("Less active than usual");
  } else if (form.activityLevel === "very-inactive") {
    score += 2;
    indicators.push("Very inactive");
  }

  if (form.movement === "difficulty-walking") {
    score += 2;
    indicators.push("Difficulty walking");
  }

  if (form.physicalCondition === "swelling") {
    score += 1;
    indicators.push("Visible swelling");
  } else if (form.physicalCondition === "wound-or-injury") {
    score += 2;
    indicators.push("Wound or injury observed");
  }

  if (form.behavior === "unusual") {
    score += 1;
    indicators.push("Unusual behavior");
  }

  if (form.otherSigns === "unusual-discharge") {
    score += 2;
    indicators.push("Unusual discharge");
  } else if (form.otherSigns === "other-concern") {
    score += 1;
    indicators.push("Other concern noted");
  }

  const riskLevel = score === 0 ? "low" : score <= 3 ? "medium" : "high";

  return {
    riskLevel,
    riskIndicators: indicators,
    recommendation: RECOMMENDATIONS[riskLevel],
  };
};

module.exports = {
  ASSESSMENT_FIELDS,
  calculateAssessmentRisk,
};
