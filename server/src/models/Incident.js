import mongoose from 'mongoose';
import { SEVERITIES, STATUSES, TIMELINE_TYPES } from '../constants/incident.js';

const { Schema } = mongoose;

/**
 * One entry in an incident's history: creation, status changes,
 * field edits and free-text notes. Embedded because entries are always
 * read together with their incident and never queried on their own.
 */
const timelineEntrySchema = new Schema(
  {
    type: { type: String, enum: TIMELINE_TYPES, required: true },
    message: { type: String, trim: true, maxlength: 1000, default: '' },
    from: { type: String, default: null },
    to: { type: String, default: null },
    author: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  },
  { timestamps: { createdAt: true, updatedAt: false } },
);

const incidentSchema = new Schema(
  {
    title: { type: String, required: true, trim: true, minlength: 3, maxlength: 120 },
    description: { type: String, trim: true, maxlength: 2000, default: '' },
    service: { type: String, required: true, trim: true, lowercase: true, maxlength: 50 },
    severity: { type: String, enum: SEVERITIES, required: true },
    status: { type: String, enum: STATUSES, default: 'open' },
    reportedBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    assignee: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    resolvedAt: { type: Date, default: null },
    // Post-mortem summary, usually written when the incident is resolved.
    rootCause: { type: String, trim: true, maxlength: 1000, default: '' },
    timeline: { type: [timelineEntrySchema], default: [] },
  },
  { timestamps: true },
);

// Indexes that match the list page filters and default sort.
incidentSchema.index({ status: 1, severity: 1 });
incidentSchema.index({ service: 1 });
incidentSchema.index({ createdAt: -1 });

incidentSchema.set('toJSON', {
  transform: (_doc, ret) => {
    delete ret.__v;
    return ret;
  },
});

export const Incident = mongoose.model('Incident', incidentSchema);
