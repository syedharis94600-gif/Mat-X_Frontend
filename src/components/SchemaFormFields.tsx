import type { SchemaFormField } from '@/src/types';

export function buildInitialFieldValues(
  fields: SchemaFormField[],
  overrides?: Record<string, string | boolean>
): Record<string, string | boolean> {
  const out: Record<string, string | boolean> = {};
  fields.forEach((f) => {
    if (overrides && overrides[f.path] !== undefined) {
      out[f.path] = overrides[f.path];
      return;
    }
    if (f.type === 'boolean' && (f.required || f.defaultVal !== undefined)) {
      const checked =
        f.initialValue === true ||
        f.initialValue === 'true' ||
        (f.initialValue === undefined && f.defaultVal === true);
      out[f.path] = checked;
      return;
    }
    if (f.type === 'boolean') {
      out[f.path] =
        f.initialValue === true
          ? 'true'
          : f.initialValue === false
            ? 'false'
            : '';
      return;
    }
    const raw =
      f.initialValue !== undefined && f.initialValue !== null
        ? f.initialValue
        : f.def !== undefined && f.def !== null
          ? f.def
          : '';
    out[f.path] =
      typeof raw === 'object' ? JSON.stringify(raw, null, 2) : String(raw);
  });
  return out;
}

export interface SchemaFieldControlProps {
  prefix: string;
  field: SchemaFormField;
  value: string | boolean | undefined;
  error?: string;
  disabled?: boolean;
  onChange: (path: string, val: string | boolean) => void;
}

export function SchemaFieldControl({
  prefix,
  field,
  value,
  error,
  disabled,
  onChange,
}: SchemaFieldControlProps) {
  const domId = `${prefix}-${field.path.replace(/[^a-zA-Z0-9_-]/g, '_')}`;
  const errId = `err-${domId}`;
  const typeLabel =
    Array.isArray(field.enumValues) && field.enumValues.length
      ? `${field.type} enum`
      : field.type || 'string';
  const unitText =
    field.unit && field.unit !== typeLabel
      ? `${field.name} · ${field.unit}`
      : `${field.name} · ${typeLabel}`;

  const hintParts = [
    `Type: ${typeLabel}${field.required ? ' (required)' : ' (optional)'}`,
  ];
  if (field.description) hintParts.push(field.description);
  if (Array.isArray(field.examples) && field.examples.length) {
    const exText = field.examples
      .slice(0, 2)
      .map((ex) => (typeof ex === 'object' ? JSON.stringify(ex) : String(ex)))
      .join(', ');
    hintParts.push(`Example: ${exText}`);
  }
  const hintText = hintParts.join(' · ');

  if (Array.isArray(field.enumValues) && field.enumValues.length) {
    const strVal = typeof value === 'string' ? value : '';
    return (
      <div className="field">
        <label className="field-label" htmlFor={domId}>
          <span>
            {field.label}
            {field.required ? (
              <span style={{ color: 'var(--brand-accent)' }} aria-hidden="true">
                {' '}
                *
              </span>
            ) : null}
          </span>
          <span className="field-unit">{unitText}</span>
        </label>
        <select
          id={domId}
          name={field.name}
          className={`select${error ? ' is-invalid' : ''}`}
          value={strVal}
          disabled={disabled}
          required={field.required}
          aria-required={field.required || undefined}
          onChange={(e) => onChange(field.path, e.target.value)}
        >
          <option value="">
            {field.required
              ? `-- Select ${field.name} --`
              : '-- Optional (omit) --'}
          </option>
          {field.enumValues.map((opt) => (
            <option key={String(opt)} value={String(opt)}>
              {String(opt)}
            </option>
          ))}
        </select>
        {field.group !== 'inclusion' ? (
          <div className="field-hint">{hintText}</div>
        ) : null}
        <div className="field-error" id={errId}>
          {error || ''}
        </div>
      </div>
    );
  }

  if (field.type === 'boolean') {
    if (field.required || field.defaultVal !== undefined) {
      const checked = value === true || value === 'true';
      return (
        <div className="field">
          <label
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '8px',
              fontSize: '13px',
              cursor: 'pointer',
            }}
            htmlFor={domId}
          >
            <input
              id={domId}
              name={field.name}
              type="checkbox"
              checked={checked}
              disabled={disabled}
              onChange={(e) => onChange(field.path, e.target.checked)}
            />
            <span>
              {field.label}
              {field.required ? (
                <span style={{ color: 'var(--brand-accent)' }} aria-hidden="true">
                  {' '}
                  *
                </span>
              ) : null}
            </span>
            <span className="field-unit">{unitText}</span>
          </label>
          <div className="field-hint">{hintText}</div>
          <div className="field-error" id={errId}>
            {error || ''}
          </div>
        </div>
      );
    }

    const strVal = typeof value === 'string' ? value : '';
    return (
      <div className="field">
        <label className="field-label" htmlFor={domId}>
          <span>
            {field.label}
            {field.required ? (
              <span style={{ color: 'var(--brand-accent)' }} aria-hidden="true">
                {' '}
                *
              </span>
            ) : null}
          </span>
          <span className="field-unit">{unitText}</span>
        </label>
        <select
          id={domId}
          name={field.name}
          className={`select${error ? ' is-invalid' : ''}`}
          value={strVal}
          disabled={disabled}
          onChange={(e) => onChange(field.path, e.target.value)}
        >
          <option value="">-- Optional (omit) --</option>
          <option value="true">true</option>
          <option value="false">false</option>
        </select>
        <div className="field-hint">{hintText}</div>
        <div className="field-error" id={errId}>
          {error || ''}
        </div>
      </div>
    );
  }

  if (field.type === 'number' || field.type === 'integer') {
    const strVal = typeof value === 'string' ? value : '';
    return (
      <div className="field">
        <label className="field-label" htmlFor={domId}>
          <span>
            {field.label}
            {field.required ? (
              <span style={{ color: 'var(--brand-accent)' }} aria-hidden="true">
                {' '}
                *
              </span>
            ) : null}
          </span>
          <span className="field-unit">{unitText}</span>
        </label>
        <input
          id={domId}
          name={field.name}
          type="number"
          step={field.step}
          min={field.min}
          max={field.max}
          value={strVal}
          placeholder={field.placeholder || undefined}
          className={`input input-mono${error ? ' is-invalid' : ''}`}
          disabled={disabled}
          required={field.required}
          aria-required={field.required || undefined}
          onChange={(e) => onChange(field.path, e.target.value)}
        />
        {field.group !== 'inclusion' && field.description ? (
          <div className="field-hint">{hintText}</div>
        ) : null}
        <div className="field-error" id={errId}>
          {error || ''}
        </div>
      </div>
    );
  }

  if (field.isTextarea) {
    const strVal = typeof value === 'string' ? value : '';
    const ph =
      field.placeholder ||
      (field.type === 'object'
        ? 'JSON object e.g. {"key": "value"} (optional)'
        : field.required
          ? ''
          : 'Optional');
    return (
      <div className="field">
        <label className="field-label" htmlFor={domId}>
          <span>
            {field.label}
            {field.required ? (
              <span style={{ color: 'var(--brand-accent)' }} aria-hidden="true">
                {' '}
                *
              </span>
            ) : null}
          </span>
          <span className="field-unit">{unitText}</span>
        </label>
        <textarea
          id={domId}
          name={field.name}
          className={`textarea${field.type === 'object' ? ' input-mono' : ''}${
            error ? ' is-invalid' : ''
          }`}
          placeholder={ph || undefined}
          value={strVal}
          disabled={disabled}
          required={field.required}
          aria-required={field.required || undefined}
          onChange={(e) => onChange(field.path, e.target.value)}
        />
        <div className="field-hint">{hintText}</div>
        <div className="field-error" id={errId}>
          {error || ''}
        </div>
      </div>
    );
  }

  const strVal = typeof value === 'string' ? value : '';
  const ph =
    field.placeholder ||
    (field.type === 'array' ? 'Comma-separated values or JSON array' : '');
  return (
    <div className="field">
      <label className="field-label" htmlFor={domId}>
        <span>
          {field.label}
          {field.required ? (
            <span style={{ color: 'var(--brand-accent)' }} aria-hidden="true">
              {' '}
              *
            </span>
          ) : null}
        </span>
        <span className="field-unit">{unitText}</span>
      </label>
      <input
        id={domId}
        name={field.name}
        type="text"
        value={strVal}
        placeholder={ph || undefined}
        className={`input input-mono${error ? ' is-invalid' : ''}`}
        disabled={disabled}
        required={field.required}
        aria-required={field.required || undefined}
        onChange={(e) => onChange(field.path, e.target.value)}
      />
      {field.group !== 'inclusion' ? (
        <div className="field-hint">{hintText}</div>
      ) : null}
      <div className="field-error" id={errId}>
        {error || ''}
      </div>
    </div>
  );
}
