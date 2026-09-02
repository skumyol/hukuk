// SPEC-014 §4–5 — Template variable binding + AI-assisted section drafting stub
// System templates blocked on lawyer input — this is the scaffold only.

export type TemplateVariable = {
  name: string;
  type: "string" | "date" | "money" | "number" | "text";
  required: boolean;
  description?: string;
};

export type BoundVariable = {
  name: string;
  value: string;
};

export type BindingResult = {
  filled: string;
  missing: string[];
  aiSections: string[]; // section names that need AI drafting
};

// --- Variable binding ---

// Placeholders reference domain data: {{matter.title}}, {{party[davaci].displayName}}, etc.
// Binding is deterministic where the source is structured.
// Missing required variables block export with a clear "fill these" list.

export function bindTemplate(
  templateBody: string,
  variables: TemplateVariable[],
  bindings: Record<string, string>,
): BindingResult {
  let filled = templateBody;
  const missing: string[] = [];
  const aiSections: string[] = [];

  // Replace all {{variable}} placeholders
  const placeholderPattern = /\{\{([^}]+)\}\}/g;
  filled = filled.replace(placeholderPattern, (match, expr: string) => {
    const trimmed = expr.trim();

    // Check if it's a simple variable name
    const value = bindings[trimmed];
    if (value !== undefined && value !== null && value !== "") {
      return formatValue(trimmed, value, variables);
    }

    // Check if it's a known variable that's missing
    const varDef = variables.find((v) => v.name === trimmed);
    if (varDef) {
      if (varDef.required) {
        missing.push(varDef.name);
      }
      return match; // Leave placeholder for optional missing vars
    }

    // Unknown placeholder — leave as-is
    return match;
  });

  // Detect AI-draftable sections (marked with <!-- AI:section_name -->)
  const aiSectionPattern = /<!-- AI:(\w+) -->/g;
  let match: RegExpExecArray | null;
  // biome-ignore lint/suspicious/noAssignInExpressions: standard regex exec loop
  while ((match = aiSectionPattern.exec(templateBody)) !== null) {
    aiSections.push(match[1]);
  }

  return { filled, missing, aiSections };
}

// --- Value formatting ---

function formatValue(varName: string, value: string, variables: TemplateVariable[]): string {
  const varDef = variables.find((v) => v.name === varName);
  if (!varDef) return value;

  switch (varDef.type) {
    case "money": {
      // Money is in kuruş — format as TL
      const kuruş = Number(value);
      if (Number.isNaN(kuruş)) return value;
      return formatKurusToTL(kuruş);
    }

    case "date": {
      // Format as Turkish date: DD.MM.YYYY
      const date = new Date(value);
      if (Number.isNaN(date.getTime())) return value;
      return formatTurkishDate(date);
    }

    case "number":
      return value;

    default:
      return value;
  }
}

function formatKurusToTL(kuruş: number): string {
  const tl = kuruş / 100;
  return tl.toLocaleString("tr-TR", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

function formatTurkishDate(date: Date): string {
  const day = String(date.getDate()).padStart(2, "0");
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const year = date.getFullYear();
  return `${day}.${month}.${year}`;
}

// --- Validation ---

export function validateTemplate(templateBody: string, variables: TemplateVariable[]): string[] {
  const errors: string[] = [];

  // Check that all declared variables have placeholders in the body
  for (const v of variables) {
    const placeholder = `{{${v.name}}}`;
    if (!templateBody.includes(placeholder)) {
      errors.push(`Variable "${v.name}" declared but not used in template body`);
    }
  }

  // Check that all placeholders in body are declared
  const placeholderPattern = /\{\{([^}]+)\}\}/g;
  let match: RegExpExecArray | null;
  // biome-ignore lint/suspicious/noAssignInExpressions: standard regex exec loop
  while ((match = placeholderPattern.exec(templateBody)) !== null) {
    const name = match[1].trim();
    const declared = variables.some((v) => v.name === name);
    if (!declared) {
      errors.push(`Placeholder "{{${name}}}" used but not declared in variables`);
    }
  }

  return errors;
}
