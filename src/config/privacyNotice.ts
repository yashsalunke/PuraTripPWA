// The AI planner has a separate, in-feature start choice; the account notice version is unchanged.
export const PRIVACY_DOCUMENT_UPDATED = 'October 28, 2026';
export const PRIVACY_SECTIONS = [
  { title: '1. Who is responsible', body: [
    'YS Digi Solutions operates PuraTrip and is responsible for the personal data it processes as the Data Fiduciary. Our privacy and grievance contact is the YS Digi Solutions privacy team at puratripapp@gmail.com.',
    'This notice applies to PuraTrip accounts, group trips, support and optional services. It explains the data, purposes, sharing and choices before you consent.'
  ] },
  { title: '2. Data and purposes', body: [
    'Account: Google or linked phone sign-in provides your name, email, account identifier and profile photo to authenticate you, maintain your profile and protect account access.',
    'Age and consent: we check your declared birth date to determine whether you are at least 18, without storing the birth date. We keep the adult declaration, method, notice version, choices and timestamps as evidence of your choices.',
    'Trip collaboration: trip names, membership, itinerary, checklists, decisions, chats, activity records and documents are processed to coordinate your group. Expenses, splits and payment records calculate balances; PuraTrip does not transfer or hold money.',
    'Optional profile fields: a verified phone number supports OTP login. Phone discovery is a separate opt-in allowing people who know your number to resolve your name and email when adding participants. Optional UPI, bank and account details support settlements; trip members receive only the settlement fields needed by the current display, including the last four account digits.',
    'Uploads: photos, videos, documents, file names, uploader identifiers and thumbnails allow storage, viewing, sharing and downloads within your trip. Upload only information you have authority to share, including about other people.',
    'Live location: if you start sharing, precise coordinates, accuracy, identity and update time are shared with trip members. Stop sharing or close the location view to stop updates and request removal of the current location record. Connectivity problems can delay removal.',
    'Optional AI itinerary planning: if you start an AI chat, the messages you choose to send and the replies are processed by Google Gemini to suggest plans. PuraTrip saves the conversation privately in your account for later access within that trip; other trip members cannot read it. You can delete a saved AI chat. Saved trip records are not sent automatically. Avoid sharing personal or sensitive information in prompts.',
    'Optional analytics: if enabled, Firebase/Google Analytics processes technical identifiers and usage events. PuraTrip also records account-linked visit, login and interaction events. Private trip identifiers, query strings and trip content are excluded from explicit analytics events.',
    'Optional notifications: device push tokens, recipient email, topic preferences and trip activity messages provide push/email updates only after opt-in. Promotional/product broadcasts require a separate choice. In-app activity records can still be available as part of the trip service.',
    'Support and security: request details, necessary account identifiers, safety reports, error reports and processing/access logs help answer requests, detect abuse, investigate incidents and maintain service reliability. AI safety blocks record minimal account, trip and category metadata for review; blocked prompt text is not recorded. Do not send passwords or OTPs in support requests.'
  ] },
  { title: '3. Consent and withdrawal', body: [
    'Sign-in uses the account information needed to authenticate you. Trip features become available after you confirm adult eligibility and consent to this notice. You choose whether to supply optional information or use optional features. Analytics, push/email notifications and promotional updates are separate choices and default to off.',
    'Open Privacy choices from the footer or Account and privacy to change your choices at any time. Withdrawing account/trip consent stops trip access; the privacy page remains available for export, correction, erasure, nomination and grievances.',
    'Withdrawal stops future consent-based processing and does not undo earlier lawful processing. Limited records may be retained for applicable legal requirements, security or the establishment, exercise or defence of legal claims. We record the relevant reason and retention period.'
  ] },
  { title: '4. Who receives information', body: [
    'Trip members can see the identity and content shared in their trip. Names and profile photos for participant suggestions are limited to people connected through shared trips. Other users cannot browse your full private profile, phone details, notification tokens or consent history.',
    'Google Firebase / Google Cloud provides authentication, phone verification, Firestore, Storage, Hosting, Cloud Functions and Cloud Messaging. Google Gemini processes optional AI planning messages when you use that feature. Google Analytics is used only after analytics opt-in. Configured SMTP infrastructure delivers opted-in emails. Authorised YS Digi Solutions staff may access necessary records for administration, security and rights requests; administrative profile and rights access is logged.',
    'If you use Google Maps or import selected files from Google Drive, Google processes the requests and information needed for those features under its applicable terms. Your original Drive files remain in your Drive.',
    'Advertising is off by default. Where offered after the required consent setup and your separate choice, Google AdSense may process advertising/device identifiers and request information. You can withdraw that choice in Privacy choices to stop future advertising requests.',
    'Providers may process information outside India, subject to applicable transfer restrictions. You can request information about processors, recipients and processing locations through an access request. We do not promise that every provider stores all data in India.'
  ] },
  { title: '5. Retention and erasure', body: [
    'Profiles, shared trip records and private AI chats remain available while needed for the account and trip purposes. Delete unwanted content or request erasure when its purpose ends; an inactive or archived trip does not mean its data has been erased.',
    'Analytics, operational and notification records have a one-year retention policy with daily expiry processing. Access and resolved privacy-request records are retained for one year from the relevant event or resolution. Temporary export access expires after 24 hours; the next daily cleanup removes the object.',
    'Account deletion closes trip access immediately and queues a repeatable cleanup. Active profile data, linked personal records and owned uploads are removed; shared finance amounts remain with anonymous participant references so other members’ balances are preserved. Unsettled balances do not prevent making a deletion request and remain a matter between participants.',
    'Restricted copies of removed records and uploads are separated from the app for one year for processing/security record obligations, then erased by scheduled cleanup, unless a specific applicable law or legal hold requires otherwise. Provider logs, backup expiry and copies already downloaded by participants require separate review and are not promised to disappear immediately.',
    'If a request concerns unstructured text, a former trip, another participant’s upload or provider-held data, use a privacy request so we can identify the data, assess the request and coordinate any necessary processor action.'
  ] },
  { title: '6. Your rights and grievances', body: [
    'You may request a summary of your personal data and processing, recipient information, correction, completion, updating or erasure. You may nominate another person to exercise your rights if you die or become incapable. Verification of identity and nominee authority is required before disclosure or changes.',
    'Use Privacy choices to download available account/trip data and submit a tracked request. The export includes available shared trip records and linked account records; original file contents are downloaded separately. Request a fuller access review for provider data, backups, former memberships or information in free text.',
    'Contact the YS Digi Solutions privacy team at puratripapp@gmail.com if you cannot access your account, are under 18 with an existing account, need language assistance or want to raise a grievance. Identify the account and issue without sharing passwords or OTPs. We verify requests using proportionate account checks rather than requesting unnecessary identity documents.',
    'We aim to respond within 30 days and resolve grievances within 90 days. Your request reference and in-app status help you follow up. After using our grievance process, you may complain to the Data Protection Board of India through its official mechanism as applicable. Request this notice and assistance in English or any language specified in the Eighth Schedule of the Constitution.'
  ] },
  { title: '7. Adults only', body: [
    'PuraTrip is restricted to users aged 18 and over. New and existing users must complete the age and current-notice checks before accessing trips. We do not offer a parental-consent route for children.',
    'Age assurance uses a self-declared birth date, not government identity verification. Do not misrepresent your age. If we learn that an account belongs to a person under 18, we restrict its use and handle a verified deletion request through privacy support. Do not upload children’s personal information without a lawful basis and authority.'
  ] },
  { title: '8. Security and changes', body: [
    'Access controls, authenticated requests and encrypted provider connections protect personal data. No service can guarantee complete security. Report suspected exposure to puratripapp@gmail.com so we can investigate, contain the incident and assess required notifications to affected people and authorities.',
    'A material change to the purposes or required consent is accompanied by an updated notice and a fresh choice before affected app access. YS Digi Solutions remains responsible for handling privacy requests and coordinating necessary action with its service providers.'
  ] },
];
