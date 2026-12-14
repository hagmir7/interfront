"use client";

import { useCallback, useEffect, useId, useRef, useState } from "react";
import Script from "next/script";
import { sendCareerApplication } from "@/services/careers";
import { ArrowLeft, ArrowRight, CircleAlert, CheckCircle2, FileCheck2, Loader2, Plus, RotateCcw, Trash2, Upload, Users } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import {
  EDUCATION_LEVELS, LANGUAGES, LANGUAGE_LEVELS, MAX_ROWS,
  buildCareerFormData, mapCareerServerErrors,
  validateCareerApplication, validateCareerFile, careerStepForField,
} from "@/lib/careers.mjs";

const STEPS = ["Coordonnées", "Parcours", "Langues", "Envoi"];

const SITE_KEY = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY;
const API_URL = process.env.NEXT_PUBLIC_API_URL;
const INITIAL_FIELDS = { first_name: "", last_name: "", email: "", phone: "", city: "", lang_arabic: "", lang_french: "", lang_english: "", lang_spanish: "", skills: "", website: "", consent: false };
const initialEducation = () => [{ id: "initial", level: "", speciality: "", year: "" }];
const initialLanguages = () => [{ id: "initial-language", language: "" }];
const controlClass = "h-9 w-full rounded-lg border border-gray-300 bg-white px-2.5 text-base md:text-sm text-gray-900 shadow-none outline-none focus-visible:border-[#e4373a] focus-visible:ring-2 focus-visible:ring-[#e4373a]/25 aria-invalid:border-red-600 disabled:opacity-60";
const primaryClass = "h-10 whitespace-normal bg-[#e4373a] px-4 text-white hover:bg-[#c82e31] focus-visible:ring-[#e4373a]/40";
const secondaryClass = "h-9 border-gray-300 text-gray-800 focus-visible:ring-[#e4373a]/40";
const legendClass = "mb-3 text-base font-semibold text-gray-900";

function ErrorText({ id, children }) {
  return children ? <p id={id} className="mt-2 text-sm text-red-700">{children}</p> : null;
}

function Field({ id, label, required, error, children }) {
  return <div className="min-w-0">
    <label htmlFor={id} className="mb-1 block text-sm font-medium text-gray-800">{label}{required && <span aria-hidden="true" className="text-[#e4373a]"> *</span>}</label>
    {children}
    <ErrorText id={`${id}-error`}>{error}</ErrorText>
  </div>;
}

function CareerTurnstile({ onToken, onFailure }) {
  const container = useRef(null);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    if (!ready || !window.turnstile || !container.current) return;
    const widget = window.turnstile.render(container.current, {
      sitekey: SITE_KEY, language: "fr", size: "compact", theme: "light",
      callback: onToken,
      "expired-callback": () => { onToken(""); onFailure("La vérification a expiré. Veuillez la renouveler."); },
      "timeout-callback": () => { onToken(""); onFailure("La vérification a expiré. Veuillez réessayer."); },
      "error-callback": () => { onToken(""); onFailure("La vérification anti-robot est indisponible. Veuillez réessayer."); },
    });
    return () => { window.turnstile?.remove(widget); };
  }, [ready, onToken, onFailure]);
  return <>
    <Script src="https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit" strategy="afterInteractive" onReady={() => setReady(true)} onError={() => onFailure("Impossible de charger la vérification anti-robot. Veuillez réessayer.")} />
    <div ref={container} />
  </>;
}

export default function CareerForm() {
  const prefix = useId();
  const sequence = useRef(0);
  const form = useRef(null);
  const fileInput = useRef(null);
  const successHeading = useRef(null);
  const sectionHeading = useRef(null);
  const panel = useRef(null);
  const successIcon = useRef(null);
  const request = useRef(null);
  const submitting = useRef(false);
  const [fields, setFields] = useState(INITIAL_FIELDS);
  const [educations, setEducations] = useState(initialEducation);
  const [experiences, setExperiences] = useState([]);
  const [languageRows, setLanguageRows] = useState(initialLanguages);
  const [cv, setCv] = useState(null);
  const [token, setToken] = useState("");
  const [challengeAttempt, setChallengeAttempt] = useState(0);
  const [errors, setErrors] = useState({});
  const [message, setMessage] = useState("");
  const [announcement, setAnnouncement] = useState("");
  const [sending, setSending] = useState(false);
  const [step, setStep] = useState(0);
  const [success, setSuccess] = useState(false);

  useEffect(() => () => request.current?.abort(), []);
  useEffect(() => {
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (success) {
      successHeading.current?.focus({ preventScroll: true });
      sectionHeading.current?.scrollIntoView({ behavior: reducedMotion ? "instant" : "smooth", block: "start" });
    }
    if (reducedMotion || !panel.current) return;
    // Animate the existing panel without remounting inputs or losing the selected file.
    const animation = panel.current.animate(
      [{ opacity: 0, transform: "translateY(12px)" }, { opacity: 1, transform: "translateY(0)" }],
      { duration: 240, easing: "cubic-bezier(0.22, 1, 0.36, 1)" },
    );
    const iconAnimation = successIcon.current?.animate(
      [{ opacity: 0, transform: "scale(0.7)" }, { opacity: 1, transform: "scale(1.06)", offset: 0.7 }, { opacity: 1, transform: "scale(1)" }],
      { duration: 420, easing: "ease-out" },
    );
    return () => { animation.cancel(); iconAnimation?.cancel(); };
  }, [step, success]);

  const id = (key) => `${prefix}-${key}`;
  function focusField(key, preventScroll = false) {
    requestAnimationFrame(() => {
      const target = [...(form.current?.querySelectorAll("[data-error-key]") || [])].find((node) => node.dataset.errorKey === key);
      target?.focus({ preventScroll });
    });
  }
  function focusFirstError(nextErrors) {
    const first = Object.keys(nextErrors)[0];
    if (first) setStep(careerStepForField(first));
    requestAnimationFrame(() => {
      const target = [...(form.current?.querySelectorAll("[data-error-key]") || [])].find((node) => nextErrors[node.dataset.errorKey]);
      target?.focus();
    });
  }
  function clearError(key) {
    setErrors((previous) => {
      const next = { ...previous };
      delete next[key];
      const [group, row] = key.split(".");
      if (row) { delete next[group]; delete next[`${group}.${row}`]; }
      return next;
    });
  }
  function changeField(event) {
    const { name, value, checked, type } = event.target;
    setFields((previous) => ({ ...previous, [name]: type === "checkbox" ? checked : value }));
    clearError(name);
  }
  function changeLanguage(rowId, language) {
    const previousLanguage = languageRows.find((row) => row.id === rowId)?.language;
    setLanguageRows((previous) => previous.map((row) => row.id === rowId ? { ...row, language } : row));
    setFields((previous) => ({ ...previous, ...(previousLanguage ? { [previousLanguage]: "" } : {}), ...(language ? { [language]: "" } : {}) }));
    if (previousLanguage) clearError(previousLanguage);
    if (language) clearError(language);
  }
  function addLanguage() {
    if (languageRows.length >= Object.keys(LANGUAGES).length || languageRows.some((row) => !row.language)) return;
    const rowId = `language-${++sequence.current}`;
    setLanguageRows((previous) => [...previous, { id: rowId, language: "" }]);
    setAnnouncement("Langue ajoutée.");
    focusField(rowId);
  }
  function removeLanguage(rowId) {
    const language = languageRows.find((row) => row.id === rowId)?.language;
    setLanguageRows((previous) => previous.length === 1 ? initialLanguages() : previous.filter((row) => row.id !== rowId));
    if (language) {
      setFields((previous) => ({ ...previous, [language]: "" }));
      clearError(language);
    }
    setAnnouncement("Langue supprimée.");
  }
  function changeRow(group, rowId, field, value) {
    const update = group === "educations" ? setEducations : setExperiences;
    update((previous) => previous.map((row) => row.id === rowId ? { ...row, [field]: value } : row));
    clearError(`${group}.${rowId}.${field}`);
  }
  function addRow(group) {
    const rows = group === "educations" ? educations : experiences;
    if (rows.length >= MAX_ROWS) return;
    const rowId = `row-${++sequence.current}`;
    const update = group === "educations" ? setEducations : setExperiences;
    update((previous) => [...previous, group === "educations" ? { id: rowId, level: "", speciality: "", year: "" } : { id: rowId, company: "", months: "" }]);
    clearError(group);
    setAnnouncement(group === "educations" ? `Formation ajoutée. ${rows.length + 1} formations.` : `Expérience ajoutée. ${rows.length + 1} expériences.`);
    focusField(`${group}.${rowId}.${group === "educations" ? "level" : "company"}`);
  }
  function removeRow(group, rowId) {
    const rows = group === "educations" ? educations : experiences;
    if (group === "educations" && rows.length === 1) return;
    const update = group === "educations" ? setEducations : setExperiences;
    update((previous) => previous.filter((row) => row.id !== rowId));
    setErrors((previous) => Object.fromEntries(Object.entries(previous).filter(([key]) => key !== group && key !== `${group}.${rowId}` && !key.startsWith(`${group}.${rowId}.`))));
    setAnnouncement(group === "educations" ? "Formation supprimée." : "Expérience supprimée.");
    focusField(`${group}-add`);
  }
  function chooseFile(event) {
    const file = event.target.files?.[0];
    if (!file) return;
    const error = validateCareerFile(file);
    if (error) {
      setCv(null);
      event.target.value = "";
      setErrors((previous) => ({ ...previous, cv: error }));
      setAnnouncement(error);
    } else {
      setCv(file);
      clearError("cv");
      setAnnouncement(`CV sélectionné : ${file.name}.`);
    }
  }
  const onToken = useCallback((value) => {
    setToken(value);
    if (value) setErrors((previous) => { const next = { ...previous }; delete next["cf-turnstile-response"]; return next; });
  }, []);
  const onChallengeFailure = useCallback((value) => setErrors((previous) => ({ ...previous, "cf-turnstile-response": value })), []);

  function scrollToForm(focusHeading = true) {
    requestAnimationFrame(() => {
      const heading = sectionHeading.current;
      if (focusHeading) heading?.focus({ preventScroll: true });
      heading?.scrollIntoView({ behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth", block: "start" });
    });
  }
  function goToStep(nextStep) {
    setStep(nextStep);
    setMessage("");
    scrollToForm();
  }
  function nextStep(event) {
    event?.preventDefault();
    const allErrors = validateCareerApplication({ ...fields, educations, experiences, selectedLanguages: languageRows.map((row) => row.language).filter(Boolean), cv, token }, { turnstileRequired: Boolean(SITE_KEY) });
    const currentErrors = Object.fromEntries(Object.entries(allErrors).filter(([key]) => careerStepForField(key) === step));
    setErrors(currentErrors);
    if (Object.keys(currentErrors).length) {
      setMessage("Veuillez corriger les champs indiqués pour continuer.");
      focusFirstError(currentErrors);
      return;
    }
    goToStep(step + 1);
  }

  async function submit(event) {
    event.preventDefault();
    if (submitting.current) return;
    if (step < STEPS.length - 1) { nextStep(); return; }
    const data = { ...fields, educations, experiences, selectedLanguages: languageRows.map((row) => row.language).filter(Boolean), cv, token };
    const nextErrors = validateCareerApplication(data, { turnstileRequired: Boolean(SITE_KEY) });
    setErrors(nextErrors);
    setMessage("");
    if (Object.keys(nextErrors).length) {
      setMessage("Veuillez corriger les champs indiqués avant d’envoyer votre candidature.");
      focusFirstError(nextErrors);
      return;
    }
    submitting.current = true;
    setSending(true);
    const controller = new AbortController();
    request.current = controller;
    const timeout = setTimeout(() => controller.abort(), 30000);
    try {
      const { body, rows } = buildCareerFormData(data);
      const response = await sendCareerApplication(API_URL, body, { signal: controller.signal });
      const result = response.data || {};
      if (response.status === 201 || (response.status === 200 && result.message === "ok")) {
        setSuccess(true);
      } else if (response.status === 422) {
        const mapped = mapCareerServerErrors(result.errors, rows);
        setErrors(mapped);
        setMessage(mapped._form || "Veuillez corriger les champs indiqués avant d’envoyer votre candidature.");
        focusFirstError(mapped);
      } else {
        setMessage(response.status === 429 ? "Trop de tentatives, réessayez plus tard." : "L’envoi a échoué. Veuillez réessayer dans quelques instants.");
      }
    } catch {
      setMessage("Impossible d’envoyer votre candidature. Vérifiez votre connexion et réessayez dans quelques instants.");
    } finally {
      clearTimeout(timeout);
      request.current = null;
      submitting.current = false;
      setSending(false);
      if (SITE_KEY) { setToken(""); setChallengeAttempt((previous) => previous + 1); }
    }
  }

  function reset() {
    setFields(INITIAL_FIELDS); setEducations(initialEducation()); setExperiences([]); setLanguageRows(initialLanguages());
    setCv(null); setToken(""); setErrors({}); setMessage(""); setAnnouncement("");
    setStep(0);
    setSuccess(false);
    focusField("first_name", true);
    scrollToForm(false);
  }

  function inputProps(key) {
    return { id: id(key), name: key, "data-error-key": key, "aria-invalid": Boolean(errors[key]), "aria-describedby": errors[key] ? `${id(key)}-error` : undefined, className: controlClass };
  }
  function groupProps(key) {
    return { id: id(key), "data-error-key": key, tabIndex: -1, "aria-describedby": errors[key] ? `${id(key)}-error` : undefined, className: "min-w-0 border-b border-gray-200 pb-4 focus-visible:outline-2 focus-visible:outline-[#e4373a]" };
  }

  return <section aria-labelledby={id("heading")} className="mt-8 w-full min-w-0 border-t border-gray-200 pt-5">
    <div className="mb-4">
      <div className="mb-2 h-1 w-12 rounded-full bg-[#e4373a]" />
      <h2 ref={sectionHeading} tabIndex={-1} id={id("heading")} className="scroll-mt-0 outline-none text-2xl font-bold tracking-tight text-gray-900 sm:text-3xl">Postuler en ligne</h2>
      <p className="mt-3 text-sm leading-relaxed text-gray-600">Présentez-nous votre parcours. Vous pouvez joindre un CV si vous le souhaitez. Les champs marqués d’un <span aria-hidden="true">*</span><span className="sr-only">astérisque</span> sont obligatoires.</p>
    </div>
    <div aria-live="polite" aria-atomic="true" className="sr-only">{announcement}</div>
    {success ? <div ref={panel} className="relative overflow-hidden rounded-2xl border border-[#e4373a]/15 bg-gradient-to-b from-[#e4373a]/5 to-white px-4 py-7 text-center sm:px-8 sm:py-9">
      <div className="mx-auto max-w-xl">
        <div ref={successIcon} className="mx-auto mb-5 flex size-20 items-center justify-center rounded-full border border-[#e4373a]/10 bg-white shadow-sm ring-8 ring-[#e4373a]/5">
          <CheckCircle2 className="size-10 text-[#e4373a]" strokeWidth={1.6} aria-hidden="true" />
        </div>
        <p className="mb-2 text-xs font-semibold uppercase tracking-widest text-[#c82e31]">Candidature reçue</p>
        <h3 ref={successHeading} tabIndex={-1} className="text-2xl font-bold tracking-tight text-gray-900 outline-none sm:text-3xl">Merci pour votre candidature !</h3>
        <p role="status" className="mt-3 text-sm leading-relaxed text-gray-600">Merci <span className="font-semibold text-gray-900">{fields.first_name}</span> pour votre intérêt pour Intercocina. Votre candidature a bien été envoyée.</p>
        <div className="mt-6 grid gap-3 text-left sm:grid-cols-2">
          <div className="flex gap-3 rounded-xl border border-gray-200/80 bg-white p-4">
            <FileCheck2 className="mt-0.5 size-5 shrink-0 text-[#e4373a]" aria-hidden="true" />
            <div><p className="text-sm font-semibold text-gray-900">Votre dossier est enregistré</p><p className="mt-1 text-xs leading-relaxed text-gray-600">Vous pouvez fermer cette page en toute tranquillité.</p></div>
          </div>
          <div className="flex gap-3 rounded-xl border border-gray-200/80 bg-white p-4">
            <Users className="mt-0.5 size-5 shrink-0 text-[#e4373a]" aria-hidden="true" />
            <div><p className="text-sm font-semibold text-gray-900">Et maintenant ?</p><p className="mt-1 text-xs leading-relaxed text-gray-600">Notre équipe RH étudiera votre profil et vous contactera si une opportunité correspond à votre parcours.</p></div>
          </div>
        </div>
        <Button type="button" onClick={reset} variant="outline" className={`${secondaryClass} mt-6 h-auto min-h-10 whitespace-normal bg-white`}><RotateCcw aria-hidden="true" />Envoyer une autre candidature</Button>
      </div>
    </div> : <form ref={form} onSubmit={submit} noValidate aria-busy={sending}>
      <div role="status" aria-live="polite" aria-atomic="true" data-error-key="_form" tabIndex={-1}>{message && <p className="mb-6 rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-800">{message}</p>}</div>
      <nav aria-label="Étapes de la candidature" className="mb-5">
        <ol className="grid grid-cols-4 gap-2">
          {STEPS.map((label, index) => <li key={label}>
            <button type="button" disabled={sending || index > step} aria-current={index === step ? "step" : undefined} onClick={() => goToStep(index)} className={`flex w-full flex-col items-center gap-1 border-b-2 pb-2 text-xs focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#e4373a] disabled:cursor-default ${index === step ? "border-[#e4373a] font-semibold text-[#c82e31]" : index < step ? "border-[#e4373a]/40 text-gray-700" : "border-gray-200 text-gray-400"}`}>
              <span className={`flex size-6 items-center justify-center rounded-full text-xs ${index <= step ? "bg-[#e4373a] text-white" : "bg-gray-100 text-gray-500"}`} aria-hidden="true">{index + 1}</span>
              <span className="text-[11px] tracking-normal sm:text-xs sm:tracking-wide">{label}</span>
            </button>
          </li>)}
        </ol>
        <p className="sr-only" aria-live="polite">Étape {step + 1} sur {STEPS.length} : {STEPS[step]}</p>
      </nav>
      <fieldset ref={panel} disabled={sending} className="min-w-0 space-y-4">
        <legend className="sr-only">Votre candidature</legend>
        <fieldset {...groupProps("personal")} hidden={step !== 0}>
          <legend className={legendClass}>Informations personnelles</legend>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {[
              ["first_name", "Prénom", "text", "given-name", 100], ["last_name", "Nom", "text", "family-name", 100],
              ["email", "Adresse e-mail", "email", "email", 191], ["phone", "Téléphone", "tel", "tel", 30], ["city", "Ville", "text", "address-level2", 100],
            ].map(([key, label, type, autoComplete, maxLength]) => <Field key={key} id={id(key)} label={label} required error={errors[key]}>
              <Input {...inputProps(key)} type={type} autoComplete={autoComplete} required maxLength={maxLength} value={fields[key]} onChange={changeField} placeholder={key === "phone" ? "+212600000000" : undefined} />
            </Field>)}
          </div>
        </fieldset>

        <fieldset {...groupProps("educations")} hidden={step !== 1}>
          <legend className={legendClass}>Formation <span className="text-[#e4373a]" aria-hidden="true">*</span></legend>
          <ErrorText id={`${id("educations")}-error`}>{errors.educations}</ErrorText>
          <div className="space-y-3">
            {educations.map((row, index) => {
              const key = `educations.${row.id}`;
              return <div key={row.id} role="group" aria-labelledby={id(`${key}-title`)} data-error-key={key} tabIndex={-1} aria-describedby={errors[key] ? `${id(key)}-error` : undefined} className="rounded-lg border border-gray-200 bg-white p-3 focus-visible:outline-2 focus-visible:outline-[#e4373a]">
                <div className="mb-2 flex items-center justify-between gap-3">
                  <h3 id={id(`${key}-title`)} className="text-sm font-semibold text-gray-700">Formation {index + 1}</h3>
                  <Button type="button" variant="ghost" size="sm" className="text-gray-600 focus-visible:ring-[#e4373a]/40" disabled={educations.length === 1} onClick={() => removeRow("educations", row.id)} aria-label={`Supprimer la formation ${index + 1}`}><Trash2 aria-hidden="true" /> Supprimer</Button>
                </div>
                <ErrorText id={`${id(key)}-error`}>{errors[key]}</ErrorText>
                <div className="grid grid-cols-1 gap-3 md:grid-cols-[minmax(0,1.2fr)_minmax(0,1.4fr)_6rem]">
                  <Field id={id(`${key}.level`)} label="Niveau" required>
                    <select {...inputProps(`${key}.level`)} required value={row.level} onChange={(event) => changeRow("educations", row.id, "level", event.target.value)}><option value="">Choisir un niveau</option>{EDUCATION_LEVELS.map((level) => <option key={level} value={level}>{level}</option>)}</select>
                  </Field>
                  <Field id={id(`${key}.speciality`)} label="Spécialité" required>
                    <Input {...inputProps(`${key}.speciality`)} required maxLength={150} value={row.speciality} placeholder="Big Data, Maintenance, Logistique…" onChange={(event) => changeRow("educations", row.id, "speciality", event.target.value)} />
                  </Field>
                  <Field id={id(`${key}.year`)} label="Année">
                    <Input {...inputProps(`${key}.year`)} className={`${controlClass} md:px-1.5 [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none`} type="number" inputMode="numeric" min={1960} max={new Date().getFullYear() + 5} step={1} placeholder="2024" value={row.year} onChange={(event) => changeRow("educations", row.id, "year", event.target.value)} />
                  </Field>
                  {["level", "speciality", "year"].some((field) => errors[`${key}.${field}`]) && <div className="col-span-full space-y-1 rounded-lg border border-red-100 bg-red-50 px-3 py-2">
                    {[["level", "Niveau"], ["speciality", "Spécialité"], ["year", "Année"]].map(([field, label]) => errors[`${key}.${field}`] && <p key={field} id={`${id(`${key}.${field}`)}-error`} className="flex items-start gap-2 text-xs leading-5 text-red-800">
                      <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                      <span className="min-w-0 break-words"><span className="font-semibold">{label} : </span>{errors[`${key}.${field}`]}</span>
                    </p>)}
                  </div>}
                </div>
              </div>;
            })}
          </div>
          <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
            <Button type="button" variant="outline" className={secondaryClass} data-error-key="educations-add" disabled={educations.length >= MAX_ROWS} onClick={() => addRow("educations")}><Plus aria-hidden="true" />Ajouter une formation</Button>
            <span className="text-xs text-gray-500">{educations.length} / {MAX_ROWS} formations · 1 minimum</span>
          </div>
        </fieldset>

        <fieldset {...groupProps("experiences")} hidden={step !== 1}>
          <legend className={legendClass}>Expérience professionnelle <span className="text-sm font-normal text-gray-500">(facultatif)</span></legend>
          <ErrorText id={`${id("experiences")}-error`}>{errors.experiences}</ErrorText>
          {!experiences.length && <p className="mb-4 text-sm text-gray-600">Vous débutez votre parcours ? Vous pouvez passer à la suite.</p>}
          <div className="space-y-3">
            {experiences.map((row, index) => {
              const key = `experiences.${row.id}`;
              return <div key={row.id} role="group" aria-labelledby={id(`${key}-title`)} data-error-key={key} tabIndex={-1} aria-describedby={errors[key] ? `${id(key)}-error` : undefined} className="rounded-lg border border-gray-200 bg-white p-3 focus-visible:outline-2 focus-visible:outline-[#e4373a]">
                <div className="mb-2 flex items-center justify-between gap-3">
                  <h3 id={id(`${key}-title`)} className="text-sm font-semibold text-gray-700">Expérience {index + 1}</h3>
                  <Button type="button" variant="ghost" size="sm" className="text-gray-600 focus-visible:ring-[#e4373a]/40" onClick={() => removeRow("experiences", row.id)} aria-label={`Supprimer l’expérience ${index + 1}`}><Trash2 aria-hidden="true" />Supprimer</Button>
                </div>
                <ErrorText id={`${id(key)}-error`}>{errors[key]}</ErrorText>
                <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                  <Field id={id(`${key}.company`)} label="Société" required error={errors[`${key}.company`]}>
                    <Input {...inputProps(`${key}.company`)} maxLength={150} value={row.company} onChange={(event) => changeRow("experiences", row.id, "company", event.target.value)} />
                  </Field>
                  <Field id={id(`${key}.months`)} label="Durée (en mois)" required error={errors[`${key}.months`]}>
                    <Input {...inputProps(`${key}.months`)} type="number" inputMode="numeric" min={1} max={600} step={1} value={row.months} onChange={(event) => changeRow("experiences", row.id, "months", event.target.value)} />
                  </Field>
                </div>
              </div>;
            })}
          </div>
          <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
            <Button type="button" variant="outline" className={secondaryClass} data-error-key="experiences-add" disabled={experiences.length >= MAX_ROWS} onClick={() => addRow("experiences")}><Plus aria-hidden="true" />Ajouter une expérience</Button>
            <span className="text-xs text-gray-500">{experiences.length} / {MAX_ROWS} expériences</span>
          </div>
        </fieldset>

        <fieldset {...groupProps("languages")} hidden={step !== 2}>
          <legend className={legendClass}>Langues <span className="text-sm font-normal text-gray-500">(facultatif)</span></legend>
          <p id={id("language-hint")} className="mb-3 text-xs leading-relaxed text-gray-600">Niveaux CECRL : A1 débutant, A2 élémentaire, B1 intermédiaire, B2 intermédiaire avancé, C1 autonome, C2 maîtrise.</p>
          <div className="space-y-3">
            {languageRows.map((row) => <div key={row.id} className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] items-end gap-2 sm:gap-3">
              <Field id={id(row.id)} label="Langue">
                <select id={id(row.id)} data-error-key={row.id} className={controlClass} value={row.language} onChange={(event) => changeLanguage(row.id, event.target.value)}>
                  <option value="">Choisir une langue</option>
                  {Object.entries(LANGUAGES).map(([key, label]) => <option key={key} value={key} disabled={languageRows.some((other) => other.id !== row.id && other.language === key)}>{label}</option>)}
                </select>
              </Field>
              <Field id={id(row.language || `level-${row.id}`)} label="Niveau" error={row.language ? errors[row.language] : undefined}>
                <select {...(row.language ? inputProps(row.language) : { id: id(`level-${row.id}`), className: controlClass })} aria-describedby={row.language ? `${id("language-hint")}${errors[row.language] ? ` ${id(row.language)}-error` : ""}` : undefined} value={row.language ? fields[row.language] : ""} onChange={changeField} disabled={!row.language}>
                  <option value="">Choisir un niveau</option>
                  {LANGUAGE_LEVELS.map((level) => <option key={level} value={level}>{level}</option>)}
                </select>
              </Field>
              <Button type="button" variant="ghost" size="sm" aria-label={`Supprimer ${LANGUAGES[row.language] || "la langue"}`} onClick={() => removeLanguage(row.id)} className="h-9 px-2 text-gray-600 hover:text-red-700"><Trash2 aria-hidden="true" /></Button>
            </div>)}
          </div>
          <Button type="button" variant="outline" className={`${secondaryClass} mt-3`} disabled={languageRows.length >= Object.keys(LANGUAGES).length || languageRows.some((row) => !row.language)} onClick={addLanguage}><Plus aria-hidden="true" />Ajouter une langue</Button>
          <div className="mt-4">
            <Field id={id("skills")} label="Compétences" error={errors.skills}>
              <textarea {...inputProps("skills")} rows={4} maxLength={2000} value={fields.skills} onChange={changeField} placeholder="Ex. : gestion de projet, Excel, service client" className={`${controlClass} h-auto min-h-24 py-2`} />
            </Field>
            <p className="mt-1 text-xs text-gray-500">Facultatif · 2 000 caractères maximum.</p>
          </div>
        </fieldset>

        <fieldset {...groupProps("cv-group")} hidden={step !== 3}>
          <legend className={legendClass}>CV <span className="text-sm font-normal text-gray-500">(facultatif)</span></legend>
          <div className="rounded-lg border border-dashed border-gray-300 bg-white p-3">
            <Upload className="mb-3 size-6 text-[#e4373a]" aria-hidden="true" />
            <Field id={id("cv")} label="Joindre votre CV (facultatif)" error={errors.cv}>
              <Input {...inputProps("cv")} ref={fileInput} type="file" accept=".pdf,.doc,.docx,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document" aria-describedby={`${id("cv-hint")}${errors.cv ? ` ${id("cv")}-error` : ""}`} className={`${controlClass} h-auto min-h-9 py-1 file:mr-3 file:rounded file:bg-gray-100 file:px-2 file:text-gray-800`} onChange={chooseFile} />
            </Field>
            <p id={id("cv-hint")} className="mt-3 text-xs text-gray-500">PDF, DOC ou DOCX · 5 Mo maximum · Nom du fichier sans double extension.</p>
            {cv && <div className="mt-3 flex flex-wrap items-center gap-3">
              <p className="min-w-0 flex-1 break-all text-sm text-gray-700">{cv.name} <span className="text-gray-500">({cv.size < 1024 ? `${cv.size} octets` : cv.size < 1024 * 1024 ? `${(cv.size / 1024).toLocaleString("fr-FR", { maximumFractionDigits: 1 })} Ko` : `${(cv.size / 1024 / 1024).toLocaleString("fr-FR", { maximumFractionDigits: 2 })} Mo`})</span></p>
              <Button type="button" variant="ghost" size="sm" aria-label="Supprimer le CV sélectionné" onClick={() => { setCv(null); if (fileInput.current) fileInput.current.value = ""; clearError("cv"); setAnnouncement("CV supprimé."); focusField("cv"); }}><Trash2 aria-hidden="true" />Supprimer</Button>
            </div>}
          </div>
        </fieldset>

        <div aria-hidden="true" className="absolute -left-[10000px] top-auto h-px w-px overflow-hidden">
          <label htmlFor={id("website")}>Site web</label>
          <input id={id("website")} name="website" value={fields.website} onChange={changeField} tabIndex={-1} autoComplete="off" />
        </div>
        <div hidden={step !== 3}>
          <div className="flex items-start gap-3">
            <input {...inputProps("consent")} type="checkbox" required checked={fields.consent} onChange={changeField} className="mt-1 size-5 shrink-0 accent-[#e4373a] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#e4373a]" />
            <label htmlFor={id("consent")} className="text-sm leading-relaxed text-gray-700">J’accepte que mes données personnelles et, le cas échéant, mon CV soient traités par Intercocina dans le cadre de ma candidature, conformément à la <a href="/policies/privacy" target="_blank" rel="noopener noreferrer" className="font-medium text-[#c82e31] underline underline-offset-2 focus-visible:outline-2 focus-visible:outline-[#e4373a]">politique de confidentialité<span className="sr-only"> (nouvel onglet)</span></a>. <span aria-hidden="true" className="text-[#e4373a]">*</span></label>
          </div>
          <ErrorText id={`${id("consent")}-error`}>{errors.consent}</ErrorText>
        </div>
        {SITE_KEY && step === 3 && <div data-error-key="cf-turnstile-response" tabIndex={-1} aria-label="Vérification anti-robot" aria-describedby={errors["cf-turnstile-response"] ? `${id("turnstile")}-error` : undefined} className="focus-visible:outline-2 focus-visible:outline-[#e4373a]">
          <CareerTurnstile key={challengeAttempt} onToken={onToken} onFailure={onChallengeFailure} />
          <ErrorText id={`${id("turnstile")}-error`}>{errors["cf-turnstile-response"]}</ErrorText>
          {errors["cf-turnstile-response"] && <Button type="button" variant="outline" className={`${secondaryClass} mt-3`} onClick={() => { setToken(""); clearError("cf-turnstile-response"); setChallengeAttempt((previous) => previous + 1); }}>Réessayer la vérification</Button>}
        </div>}
        <div className="flex items-center justify-between gap-3 pt-2">
          {step > 0 ? <Button type="button" variant="outline" className={secondaryClass} onClick={() => goToStep(step - 1)}><ArrowLeft aria-hidden="true" />Précédent</Button> : <span className="text-xs text-gray-500">Étape 1 sur {STEPS.length}</span>}
          {step < STEPS.length - 1 ? <Button type="button" className={primaryClass} onClick={nextStep}>Continuer<ArrowRight aria-hidden="true" /></Button> : <Button type="submit" disabled={sending} className={primaryClass}>{sending && <Loader2 className="animate-spin" aria-hidden="true" />}{sending ? "Envoi en cours…" : "Envoyer ma candidature"}</Button>}
        </div>
      </fieldset>
    </form>}
  </section>;
}
