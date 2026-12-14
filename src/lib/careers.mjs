export const EDUCATION_LEVELS = [
  "Baccalauréat",
  "Spécialisation professionnelle",
  "Qualification professionnelle",
  "Technicien",
  "Technicien spécialisé",
  "DEUG",
  "DEUP",
  "DUT",
  "BTS",
  "Licence fondamentale",
  "Licence professionnelle",
  "Bachelor",
  "Diplôme d'ingénieur",
  "Master",
  "Master spécialisé",
  "Doctorat",
];
export const LANGUAGE_LEVELS = ["A1", "A2", "B1", "B2", "C1", "C2"];
export const LANGUAGES = { lang_arabic: "Arabe", lang_french: "Français", lang_english: "Anglais", lang_spanish: "Espagnol" };
export const MAX_ROWS = 10;
export const MAX_CV_SIZE = 5 * 1024 * 1024;
const PERSONAL = { first_name: 100, last_name: 100, email: 191, phone: 30, city: 100 };
const MAX_SKILLS_LENGTH = 2000;
const MIME_TYPES = {
  pdf: ["application/pdf"],
  doc: ["application/msword"],
  docx: ["application/vnd.openxmlformats-officedocument.wordprocessingml.document"],
};
const text = (value) => String(value ?? "").trim();

export function activeExperiences(rows) {
  return rows.filter((row) => text(row.company) || text(row.months));
}

export function validateCareerFile(file) {
  if (!file) return "";
  const extension = file.name.split(".").pop().toLowerCase();
  if (file.name.split(".").length !== 2 || !MIME_TYPES[extension] ||
    (file.type && file.type !== "application/octet-stream" && !MIME_TYPES[extension].includes(file.type))) {
    return "Choisissez un fichier PDF, DOC ou DOCX, sans double extension.";
  }
  if (file.size > MAX_CV_SIZE) return "Le CV ne doit pas dépasser 5 Mo.";
  return "";
}

export function validateCareerApplication(data, { currentYear = new Date().getFullYear(), turnstileRequired = false } = {}) {
  const errors = {};
  for (const [field, max] of Object.entries(PERSONAL)) {
    if (!text(data[field])) errors[field] = "Ce champ est obligatoire.";
    else if (text(data[field]).length > max) errors[field] = `Ce champ ne doit pas dépasser ${max} caractères.`;
  }
  if (text(data.email) && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(text(data.email))) errors.email = "Saisissez une adresse e-mail valide.";
  if (text(data.phone) && !/^\+?[0-9][0-9\s().-]{5,28}[0-9]$/.test(text(data.phone))) errors.phone = "Saisissez un numéro de téléphone valide.";
  if (!data.educations.length || data.educations.length > MAX_ROWS) errors.educations = "Ajoutez entre 1 et 10 formations.";
  for (const row of data.educations) {
    const key = `educations.${row.id}`;
    if (!EDUCATION_LEVELS.includes(row.level)) errors[`${key}.level`] = "Choisissez un niveau de formation.";
    if (!text(row.speciality)) errors[`${key}.speciality`] = "Indiquez votre spécialité.";
    else if (text(row.speciality).length > 150) errors[`${key}.speciality`] = "La spécialité ne doit pas dépasser 150 caractères.";
    if (text(row.year) && (!/^\d{4}$/.test(text(row.year)) || Number(row.year) < 1960 || Number(row.year) > currentYear + 5)) {
      errors[`${key}.year`] = `Saisissez une année sur 4 chiffres, entre 1960 et ${currentYear + 5}.`;
    }
  }
  if (data.experiences.length > MAX_ROWS) errors.experiences = "Vous pouvez ajouter au maximum 10 expériences.";
  for (const row of activeExperiences(data.experiences)) {
    const key = `experiences.${row.id}`;
    if (!text(row.company)) errors[`${key}.company`] = "Indiquez le nom de la société.";
    else if (text(row.company).length > 150) errors[`${key}.company`] = "Le nom de la société ne doit pas dépasser 150 caractères.";
    if (!/^\d+$/.test(text(row.months)) || Number(row.months) < 1 || Number(row.months) > 600) errors[`${key}.months`] = "Saisissez un nombre entier de 1 à 600 mois.";
  }
  for (const key of Object.keys(LANGUAGES)) {
    if (data[key] && !LANGUAGE_LEVELS.includes(data[key])) errors[key] = "Choisissez un niveau de A1 à C2.";
    else if (data.selectedLanguages?.includes(key) && !data[key]) errors[key] = "Choisissez un niveau pour cette langue.";
  }
  if (text(data.skills).length > MAX_SKILLS_LENGTH) errors.skills = `Les compétences ne doivent pas dépasser ${MAX_SKILLS_LENGTH} caractères.`;
  const fileError = validateCareerFile(data.cv);
  if (fileError) errors.cv = fileError;
  if (!data.consent) errors.consent = "Votre consentement est nécessaire pour envoyer votre candidature.";
  if (turnstileRequired && !data.token) errors["cf-turnstile-response"] = "Veuillez effectuer la vérification anti-robot.";
  return errors;
}

export function buildCareerFormData(data) {
  const body = new FormData();
  for (const field of Object.keys(PERSONAL)) body.append(field, text(data[field]));
  for (const key of Object.keys(LANGUAGES)) body.append(key, data[key] || "");
  body.append("skills", text(data.skills));
  body.append("website", data.website || "");
  body.append("consent", data.consent ? "1" : "0");
  if (data.cv) body.append("cv", data.cv, data.cv.name);
  if (data.token) body.append("cf-turnstile-response", data.token);
  const rows = { educations: data.educations, experiences: activeExperiences(data.experiences) };
  for (const [group, list] of Object.entries(rows)) {
    list.forEach((row, index) => {
      const fields = group === "educations" ? ["level", "speciality", "year"] : ["company", "months"];
      for (const field of fields) {
        if (field !== "year" || text(row[field])) body.append(`${group}[${index}][${field}]`, text(row[field]));
      }
    });
  }
  return { body, rows };
}

// Resolve Laravel's submitted indexes to stable UI row IDs, including skipped empty experiences.
export function mapCareerServerErrors(serverErrors, rows) {
  const errors = {};
  for (const [key, messages] of Object.entries(serverErrors || {})) {
    const message = Array.isArray(messages) ? messages.find((item) => typeof item === "string") : messages;
    if (typeof message !== "string") continue;
    const match = /^(educations|experiences)\.(\d+)(?:\.(level|speciality|year|company|months))?$/.exec(key);
    if (match) {
      const [, group, index, field] = match;
      const row = rows[group]?.[Number(index)];
      if (row) errors[`${group}.${row.id}${field ? `.${field}` : ""}`] = message;
      else errors._form = message;
    } else if (key in PERSONAL || key in LANGUAGES || ["skills", "cv", "consent", "educations", "experiences", "cf-turnstile-response"].includes(key)) {
      errors[key] = message;
    } else {
      errors._form = message;
    }
  }
  return errors;
}

export function careerStepForField(key) {
  if (key.startsWith("educations") || key.startsWith("experiences")) return 1;
  if (key.startsWith("lang_") || key === "skills") return 2;
  if (["cv", "consent", "cf-turnstile-response", "_form"].includes(key)) return 3;
  return 0;
}
