import { useState } from 'react';
import { getErrorMessage, getFieldErrors } from '../api/client.js';
import { SEVERITIES, SEVERITY_LABELS } from '../constants/incident.js';
import { ErrorBanner } from './Feedback.jsx';

const EMPTY = { title: '', description: '', service: '', severity: 'SEV3', assignee: '', rootCause: '' };

/** Same rules as the API validator, so users get instant feedback. */
export function validateIncident(values) {
  const errors = {};
  const title = values.title.trim();
  const service = values.service.trim();
  if (title.length < 3) errors.title = 'Title must be at least 3 characters';
  else if (title.length > 120) errors.title = 'Title must be at most 120 characters';
  if (service.length < 2) errors.service = 'Service must be at least 2 characters';
  else if (!/^[a-zA-Z0-9-]+$/.test(service)) errors.service = 'Use letters, numbers and hyphens only';
  if (values.description.length > 2000) errors.description = 'Description must be at most 2000 characters';
  if ((values.rootCause ?? '').trim().length > 1000) errors.rootCause = 'Root cause must be at most 1000 characters';
  if (!SEVERITIES.includes(values.severity)) errors.severity = 'Pick a severity';
  return errors;
}

/**
 * Used for both "Report incident" and "Edit incident".
 * onSubmit receives cleaned values and may throw an API error; field errors
 * from the server are shown under the matching inputs.
 * showRootCause adds the post-mortem field (edit mode for resolved incidents).
 */
export default function IncidentForm({
  initialValues,
  users = [],
  onSubmit,
  onCancel,
  submitLabel = 'Save',
  showRootCause = false,
}) {
  const [values, setValues] = useState({ ...EMPTY, ...initialValues });
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  function handleChange(event) {
    const { name, value } = event.target;
    setValues((prev) => ({ ...prev, [name]: value }));
    if (errors[name]) setErrors((prev) => ({ ...prev, [name]: undefined }));
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setFormError('');

    const clientErrors = validateIncident(values);
    setErrors(clientErrors);
    if (Object.keys(clientErrors).length > 0) return;

    setSubmitting(true);
    try {
      await onSubmit({
        title: values.title.trim(),
        description: values.description.trim(),
        service: values.service.trim().toLowerCase(),
        severity: values.severity,
        assignee: values.assignee || null,
        ...(showRootCause && { rootCause: values.rootCause.trim() }),
      });
    } catch (err) {
      setErrors(getFieldErrors(err));
      setFormError(getErrorMessage(err));
      setSubmitting(false);
    }
  }

  return (
    <form className="form" onSubmit={handleSubmit} noValidate>
      <ErrorBanner message={formError} />

      <Field label="Title" name="title" error={errors.title}>
        <input
          id="title"
          name="title"
          value={values.title}
          onChange={handleChange}
          placeholder="e.g. Checkout returns 502 errors"
          maxLength={120}
          autoFocus
        />
      </Field>

      <div className="form__row">
        <Field label="Service" name="service" error={errors.service} hint="Lowercase, e.g. payments-api">
          <input id="service" name="service" value={values.service} onChange={handleChange} placeholder="payments-api" />
        </Field>

        <Field label="Severity" name="severity" error={errors.severity}>
          <select id="severity" name="severity" value={values.severity} onChange={handleChange}>
            {SEVERITIES.map((sev) => (
              <option key={sev} value={sev}>
                {SEVERITY_LABELS[sev]}
              </option>
            ))}
          </select>
        </Field>

        <Field label="Assignee" name="assignee" error={errors.assignee}>
          <select id="assignee" name="assignee" value={values.assignee} onChange={handleChange}>
            <option value="">Unassigned</option>
            {users.map((u) => (
              <option key={u._id} value={u._id}>
                {u.name}
              </option>
            ))}
          </select>
        </Field>
      </div>

      <Field label="Description" name="description" error={errors.description} hint={`${values.description.length}/2000`}>
        <textarea
          id="description"
          name="description"
          rows={5}
          value={values.description}
          onChange={handleChange}
          placeholder="What is happening? Who is affected? Any error messages?"
        />
      </Field>

      {showRootCause && (
        <Field label="Root cause" name="rootCause" error={errors.rootCause} hint={`${values.rootCause.length}/1000`}>
          <textarea
            id="rootCause"
            name="rootCause"
            rows={3}
            value={values.rootCause}
            onChange={handleChange}
            maxLength={1000}
            placeholder="What caused it, and what fixed it?"
          />
        </Field>
      )}

      <div className="form__actions">
        {onCancel && (
          <button type="button" className="btn btn--ghost" onClick={onCancel} disabled={submitting}>
            Cancel
          </button>
        )}
        <button type="submit" className="btn btn--primary" disabled={submitting}>
          {submitting ? 'Saving…' : submitLabel}
        </button>
      </div>
    </form>
  );
}

function Field({ label, name, error, hint, children }) {
  return (
    <div className={`field ${error ? 'field--error' : ''}`}>
      <label htmlFor={name}>{label}</label>
      {children}
      {error ? <span className="field__error">{error}</span> : hint && <span className="field__hint">{hint}</span>}
    </div>
  );
}
