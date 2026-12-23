import React from "react";

export type FormFieldOption = string | { value: string; label: string };

interface FormFieldProps {
  label: string;
  name: string;
  type?: string;
  required?: boolean;
  placeholder?: string;
  selectPlaceholder?: string;
  helperText?: string;
  error?: string;
  defaultValue?: string;
  value?: string;
  onChange?: (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => void;
  options?: FormFieldOption[];
  textarea?: boolean;
  maxLength?: number;
  minLength?: number;
  inputMode?: React.HTMLAttributes<HTMLInputElement>["inputMode"];
  autoComplete?: string;
  id?: string;
}

export function FormField({
  label,
  name,
  type = "text",
  required,
  placeholder,
  selectPlaceholder,
  helperText,
  error,
  defaultValue,
  value,
  onChange,
  options,
  textarea,
  maxLength,
  minLength,
  inputMode,
  autoComplete,
  id,
}: FormFieldProps) {
  const cleanLabel = label.replace(/\s*\*$/, "").trim();
  const lowerName = name.toLowerCase();
  const isPhoneField = type === "tel" || (type === "text" && lowerName.includes("phone"));
  const isEmailField = type === "email" || lowerName.includes("email");

  const inputType = isPhoneField ? "tel" : isEmailField ? "email" : type;
  const resolvedInputMode =
    inputMode ?? (isPhoneField ? "tel" : isEmailField ? "email" : undefined);
  const resolvedAutoComplete =
    autoComplete ??
    (isPhoneField
      ? "tel"
      : isEmailField
      ? "email"
      : name === "name" || name === "yourName"
      ? "name"
      : undefined);

  const fieldId = id || `service-field-${name}`;
  const hintId = helperText ? `${fieldId}-hint` : undefined;
  const errorId = error ? `${fieldId}-error` : undefined;
  const describedBy = [errorId, hintId].filter(Boolean).join(" ") || undefined;

  const baseInputClass =
    "mt-1.5 w-full rounded-xl border border-[#d2d2d7] bg-white px-4 py-3 text-sm font-normal text-[#1d1d1f] placeholder:text-[#86868b] outline-none transition focus:border-[#b17d12] focus:ring-3 focus:ring-[#d8a72d]/20";
  const inputClass = error ? `${baseInputClass} is-invalid border-red-400` : baseInputClass;

  return (
    <label className="service-form-field block text-xs sm:text-sm font-medium text-[#1d1d1f] tracking-tight" htmlFor={fieldId}>
      <span className="service-field-label-row">
        <span>{cleanLabel}</span>
        {required ? (
          <span className="service-field-required" aria-hidden="true">
            *
          </span>
        ) : (
          <span className="service-field-optional">Optional</span>
        )}
      </span>

      {options ? (
        <select
          id={fieldId}
          name={name}
          required={required}
          aria-invalid={error ? "true" : undefined}
          aria-describedby={describedBy}
          data-field-label={cleanLabel}
          className={inputClass}
          defaultValue={value === undefined ? defaultValue ?? "" : undefined}
          value={value}
          onChange={onChange}
        >
          <option value="" disabled={required}>
            {selectPlaceholder || placeholder || "Select an option"}
          </option>
          {options.map((option) => {
            const optVal = typeof option === "string" ? option : option.value;
            const optLabel = typeof option === "string" ? option : option.label;
            return (
              <option key={optVal} value={optVal}>
                {optLabel}
              </option>
            );
          })}
        </select>
      ) : textarea ? (
        <textarea
          id={fieldId}
          name={name}
          required={required}
          aria-invalid={error ? "true" : undefined}
          aria-describedby={describedBy}
          data-field-label={cleanLabel}
          placeholder={placeholder}
          defaultValue={value === undefined ? defaultValue : undefined}
          value={value}
          onChange={onChange}
          maxLength={maxLength}
          minLength={minLength}
          className={`${inputClass} min-h-28 resize-y`}
        />
      ) : (
        <input
          id={fieldId}
          name={name}
          type={inputType}
          inputMode={resolvedInputMode}
          autoComplete={resolvedAutoComplete}
          required={required}
          aria-invalid={error ? "true" : undefined}
          aria-describedby={describedBy}
          data-field-label={cleanLabel}
          placeholder={placeholder}
          defaultValue={value === undefined ? defaultValue : undefined}
          value={value}
          onChange={onChange}
          maxLength={maxLength}
          minLength={minLength}
          className={inputClass}
        />
      )}

      {helperText && (
        <small id={hintId} className="service-field-hint">
          {helperText}
        </small>
      )}
      {error && (
        <span id={errorId} className="service-field-error" role="alert">
          {error}
        </span>
      )}
    </label>
  );
}
