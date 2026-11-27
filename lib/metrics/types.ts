/** Normalized source/overlay row shapes. Timestamps are ISO-8601 strings WITH +05:30 offset (IST). */
export interface SrcEvent { event_name: string; history_start: string; history_end: string; event_starts_at: string; event_ends_at: string; timezone: string; currency: string; fictional?: boolean }
export interface SrcTarget { effective_at: string; identified_external_people_goal: number; registration_goal: number; unique_external_visitors_goal: number; marketing_budget_inr: number; target_version: string }
export interface SrcCampaign { campaign_id: string; campaign_name: string; channel: string; target_audience: string; objective: string; owner_id: string; owner_name: string; created_at: string; planned_start_at: string; planned_end_at: string }
export interface SrcDaily { activity_id: string; campaign_id: string; owner_id?: string; activity_date: string; impressions: number; clicks: number; reported_reach: number; landing_page_sessions: number; registration_starts: number; marketing_spend_inr: number; platform: string; simulated?: boolean }
export type PersonType = 'external' | 'internal' | 'staff' | 'test';
export interface SrcPerson { person_id: string; person_name?: string; person_type: PersonType; first_seen_at: string; first_touch_source: string; first_campaign_id: string | null; owner_id?: string; simulated?: boolean }
export interface SrcInteraction { interaction_id: string; person_id: string; campaign_id: string | null; occurred_at: string; event_type: string; detail?: string }
export interface SrcRegistration { registration_id: string; person_id: string; campaign_id: string | null; registered_at: string; simulated?: boolean }
export type RegStatus = 'interested' | 'confirmed' | 'cancelled' | 'waitlisted';
export interface SrcHistory { history_id: string; registration_id: string; person_id: string; campaign_id: string | null; effective_at: string; status: RegStatus; simulated?: boolean }
export interface SrcCheckin { event_id: string; person_id: string; registration_id: string | null; campaign_id: string | null; occurred_at: string; result: 'admitted' | 'denied' | 'pending'; verification: 'verified' | 'unverified'; source: 'scanner' | 'manual'; simulated?: boolean }

export interface SourceData {
  event: SrcEvent; targets: SrcTarget[]; campaigns: SrcCampaign[]; daily: SrcDaily[]; people: SrcPerson[];
  interactions: SrcInteraction[]; registrations: SrcRegistration[]; history: SrcHistory[]; checkins: SrcCheckin[];
}
export type Mode = 'historical' | 'demo';

/** A ratio that never yields NaN/Infinity: value is null when the denominator is 0. */
export interface Ratio { value: number | null; numerator: number; denominator: number }
export interface Quarantined { table: string; id: string; reason: string; rows: unknown[] }
