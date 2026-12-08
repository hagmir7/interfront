import assert from "node:assert/strict";
import test from "node:test";
import { activeExperiences, buildCareerFormData, careerStepForField, mapCareerServerErrors, MAX_CV_SIZE, sendCareerApplication, validateCareerApplication, validateCareerFile } from "../src/lib/careers.mjs";
const cv = () => new File(["%PDF-1.4"], "cv.pdf", { type: "application/pdf" });
const valid = () => ({
  first_name: "Ali", last_name: "Test", email: "ali@test.com", phone: "+212600000000", city: "Nador", consent: true, website: "", cv: cv(),
  educations: [{ id: "edu-a", level: "Bac+2", speciality: "Maintenance", year: "2022" }, { id: "edu-b", level: "Licence professionnelle", speciality: "Logistique", year: "" }],
  experiences: [{ id: "exp-a", company: "ACME", months: "18" }, { id: "empty", company: " ", months: "" }, { id: "exp-b", company: "Example", months: "12" }],
  lang_arabic: "C2", lang_french: "B2", lang_english: "", lang_spanish: "",
});
test("complete careers application validates; empty experiences and languages are optional", () => {
  assert.deepEqual(validateCareerApplication(valid()), {});
  assert.equal(activeExperiences(valid().experiences).length, 2);
  assert.deepEqual(validateCareerApplication({ ...valid(), experiences: [], lang_french: "", lang_arabic: "" }), {});
});
test("required fields, formats, consent, education minimum and Turnstile produce field errors", () => {
  const errors = validateCareerApplication({ ...valid(), first_name: " ", last_name: "", email: "ali@", phone: "wrong", city: "", consent: false, cv: null, educations: [] }, { turnstileRequired: true });
  for (const key of ["first_name", "last_name", "email", "phone", "city", "consent", "educations", "cf-turnstile-response"]) assert.ok(errors[key], key);
  assert.ok(validateCareerApplication({ ...valid(), lang_french: "D1" }).lang_french);
});
test("education rules enforce level, speciality and year format/range", () => {
  for (const year of ["22", "1959", "2032", "2022.5", "2e03"]) {
    const data = valid(); data.educations[0].year = year;
    assert.ok(validateCareerApplication(data, { currentYear: 2026 })["educations.edu-a.year"], year);
  }
  const data = valid(); data.educations[0].level = "Inconnu"; data.educations[0].speciality = "";
  assert.ok(validateCareerApplication(data)["educations.edu-a.level"]);
  assert.ok(validateCareerApplication(data)["educations.edu-a.speciality"]);
});
test("partial experience rows require company and integer months from 1 to 600", () => {
  for (const months of ["", "0", "601", "1.5", "-1", "2e1"]) {
    const data = valid(); data.experiences[0].months = months;
    assert.ok(validateCareerApplication(data)["experiences.exp-a.months"], months);
  }
  const data = valid(); data.experiences[0].company = "";
  assert.ok(validateCareerApplication(data)["experiences.exp-a.company"]);
});
test("row counts and maximum lengths agree with backend bounds", () => {
  const data = valid(); data.educations = Array.from({ length: 11 }, (_, index) => ({ ...data.educations[0], id: index }));
  data.experiences = Array.from({ length: 11 }, (_, index) => ({ ...data.experiences[0], id: index })); data.city = "x".repeat(101);
  const errors = validateCareerApplication(data);
  assert.ok(errors.educations); assert.ok(errors.experiences); assert.ok(errors.city);
});
test("CV checks accept supported files and reject wrong type, MIME mismatch, double extension and 6 MB", () => {
  assert.equal(validateCareerFile(cv()), "");
  assert.equal(validateCareerFile(new File(["doc"], "cv.doc", { type: "application/msword" })), "");
  assert.equal(validateCareerFile(new File(["docx"], "cv.docx", { type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document" })), "");
  assert.equal(validateCareerFile({ name: "cv.pdf", type: "", size: MAX_CV_SIZE }), "");
  for (const file of [new File(["x"], "cv.txt"), new File(["x"], "cv.pdf", { type: "text/plain" }), new File(["x"], "cv.exe.pdf"), { name: "cv.pdf", type: "application/pdf", size: 6 * 1024 * 1024 }]) assert.ok(validateCareerFile(file));
});
test("FormData uses exact bracket keys, omits stable IDs, compacts empty rows and sends consent as 1", () => {
  const { body, rows } = buildCareerFormData({ ...valid(), token: "challenge-token" });
  assert.equal(body.get("educations[0][level]"), "Bac+2");
  assert.equal(body.get("educations[0][year]"), "2022");
  assert.equal(body.get("educations[1][speciality]"), "Logistique");
  assert.equal(body.has("educations[1][year]"), false);
  assert.equal(body.get("experiences[0][company]"), "ACME");
  assert.equal(body.get("experiences[1][months]"), "12");
  assert.equal(body.has("experiences[2][company]"), false);
  assert.equal(body.has("educations[0][id]"), false);
  assert.equal(body.get("consent"), "1"); assert.equal(body.get("website"), "");
  assert.equal(body.get("cf-turnstile-response"), "challenge-token");
  assert.equal(body.get("cv").name, "cv.pdf"); assert.equal(body.get("lang_english"), "");
  assert.equal(rows.experiences[1].id, "exp-b");
});
test("422 indexes map to stable row IDs after removal and skipped blank rows", () => {
  const data = valid(); data.educations = data.educations.slice(1);
  const { rows } = buildCareerFormData(data);
  const mapped = mapCareerServerErrors({ "educations.0.level": ["Niveau invalide"], "experiences.1.months": ["Durée invalide"], email: ["E-mail invalide"], educations: ["Formation requise"], "experiences.0": ["Ligne invalide"] }, rows);
  assert.deepEqual(mapped, { "educations.edu-b.level": "Niveau invalide", "experiences.exp-b.months": "Durée invalide", email: "E-mail invalide", educations: "Formation requise", "experiences.exp-a": "Ligne invalide" });
});
test("fetch uses environment origin, FormData and Accept without Content-Type or authentication", async () => {
  const { body } = buildCareerFormData(valid()); const signal = new AbortController().signal;
  await sendCareerApplication("https://backend.example/", body, { signal, fetcher: async (url, options) => {
    assert.equal(url, "https://backend.example/api/careers/applications"); assert.equal(options.method, "POST");
    assert.deepEqual(options.headers, { Accept: "application/json" }); assert.equal(options.body, body);
    assert.equal(options.signal, signal); assert.equal(options.credentials, "omit");
    return new Response("{}", { status: 201 });
  } });
  await assert.rejects(sendCareerApplication("", body));
});

test("CV is optional and absent from multipart when omitted", () => {
 const data = { ...valid(), cv: null };
 assert.deepEqual(validateCareerApplication(data), {});
 assert.equal(buildCareerFormData(data).body.has("cv"), false);
});

test("step errors return to the corresponding step and new education levels validate", () => {
 for (const [key, step] of [["email", 0], ["educations.edu-a.level", 1], ["experiences.exp-a.months", 1], ["lang_french", 2], ["cv", 3], ["consent", 3], ["cf-turnstile-response", 3]]) assert.equal(careerStepForField(key), step);
 for (const level of ["Bac", "Technicien", "Technicien spécialisé", "Master", "Doctorat"]) {
  const data = valid(); data.educations[0].level = level;
  assert.deepEqual(validateCareerApplication(data), {});
 }
});

test("careers URL accepts an origin or an API base without duplicating /api", async () => {
 for (const base of ["http://localhost:8000", "http://localhost:8000/", "http://localhost:8000/api", "http://localhost:8000/api/"]) {
  await sendCareerApplication(base, new FormData(), { fetcher: async (url) => {
   assert.equal(url, "http://localhost:8000/api/careers/applications");
   return new Response("{}", { status: 422 });
  }});
 }
});
