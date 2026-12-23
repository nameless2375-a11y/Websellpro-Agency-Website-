/**
 * WebSellPro contact intake — Google Apps Script web app (v2, 2026-11-01).
 *
 * Receives one enquiry from the website's server (src/app/api/contact/route.ts)
 * and appends it to the "Website Enquiries" tab of the leads spreadsheet.
 * The tab is created, with its header row, on the first enquiry if it does not exist.
 * Sheet1 (Lead Finder data) and Sheet2 (the v1 intake) are never touched.
 *
 * DEPLOY: Deploy > Manage deployments > edit the existing web-app deployment >
 *   Version: New version.   Execute as: Me.   Who has access: Anyone.
 * Editing the existing deployment keeps the /exec URL unchanged. "Anyone" is
 * required for a server-to-server call; the shared secret below is what
 * actually gates writes. The first run asks you to authorise the Mail scope
 * (only used when NOTIFY_EMAIL is set).
 *
 * SCRIPT PROPERTIES (Project Settings > Script Properties):
 *   CONTACT_SECRET  required. Same value as CONTACT_WEBHOOK_SECRET in Vercel.
 *                   If it is missing the script refuses every request.
 *   CONTACT_SECRET_NEW  optional. Replacement secret accepted only during a
 *                   dual-secret rotation; same value as CONTACT_WEBHOOK_SECRET_NEW.
 *   NOTIFY_EMAIL    optional. Your address; you get one plain email per new
 *                   enquiry (name, business, category, service and the sheet
 *                   row, never the message body or contact details).
 *   TAB_NAME        optional. Defaults to "Website Enquiries".
 *   SHEET_ID        only if this script is NOT bound to the spreadsheet
 *                   (standalone project). Leave unset when bound.
 *
 * Apps Script cannot read request headers or set HTTP status codes, so:
 *   - the secret arrives in the JSON body as `secret`;
 *   - every reply is HTTP 200 and the JSON body is the truth:
 *       { ok: true, row: <sheet row number> }                 written and read back
 *       { ok: true, row: <n>, duplicate: true }               this submission id was already stored
 *       { ok: false, error: <short code> }                    not written
 * The website treats anything other than ok:true + a row number as a failure.
 *
 * Nothing the visitor typed is ever logged from here.
 */

var DEFAULT_TAB = 'Website Enquiries';
var SOURCE = 'websellpro-agency-contact';
var BUSINESS_CATEGORIES = [
  'Cafe or restaurant',
  'Dental practice or clinic',
  'Gym or fitness',
  'Salon or spa',
  'Real estate or interiors',
  'Other'
];
var SERVICES_REQUIRED = [
  'New website',
  'Rebuild or rescue an existing site',
  'Fixed-price local business site',
  'Not sure yet'
];
var CONSENT_VERSION = 'privacy-2026-12-20';
// Transition window (2026-12-21): the site was redeployed with the 2026-12-20
// policy version, but an older site build may still send the previous one. Both
// exact versions are accepted while the rollout completes. Remove
// CONSENT_VERSION_LEGACY (and its use below) once every deployed site sends only
// CONSENT_VERSION. This is an allowlist of two real policy versions, not a
// loosening of the consent requirement.
var CONSENT_VERSION_LEGACY = 'privacy-2026-10-31';
var HEADERS = [
  'Submission ID', 'Timestamp', 'Name', 'Business', 'Email', 'Phone',
  'Business Category', 'Service Required', 'Message', 'Landing Page',
  'Referrer', 'UTM Source', 'UTM Medium', 'UTM Campaign', 'Consent',
  'Lead Status', 'Source'
];
var COL = { id: 1, email: 5, source: 17 };
var LIMITS = {
  name: 120, email: 200, phone: 30, businessName: 160, category: 60, service: 60,
  message: 5000, path: 200, utm: 100, referrer: 100, consent: 80, status: 20
};
var EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
var SUBMISSION_ID = /^WSP-[A-Z0-9]{12}$/;

function reply_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(
    ContentService.MimeType.JSON
  );
}

// Compares over the longer length with no early exit, so response time does not
// reveal how many leading characters of a guess were right.
function safeEqual_(a, b) {
  if (a === null || a === undefined || b === null || b === undefined) return false;
  a = String(a);
  b = String(b);
  var diff = a.length ^ b.length;
  var n = Math.max(a.length, b.length);
  for (var i = 0; i < n; i++) {
    diff |= (a.charCodeAt(i) || 0) ^ (b.charCodeAt(i) || 0);
  }
  return diff === 0;
}

function text_(value, max) {
  return typeof value === 'string' ? value.trim().substring(0, max) : '';
}

function doGet() {
  // Opening the URL in a browser must reveal nothing and write nothing.
  return reply_({ ok: false, error: 'method_not_allowed' });
}

function getSheet_(props) {
  var id = props.getProperty('SHEET_ID');
  var ss = id ? SpreadsheetApp.openById(id) : SpreadsheetApp.getActiveSpreadsheet();
  if (!ss) return null;
  var tab = props.getProperty('TAB_NAME') || DEFAULT_TAB;
  var sheet = ss.getSheetByName(tab);
  if (!sheet) {
    sheet = ss.insertSheet(tab);
    sheet.getRange(1, 1, 1, HEADERS.length).setValues([HEADERS]).setFontWeight('bold');
    sheet.setFrozenRows(1);
  }
  return sheet;
}

function doPost(e) {
  var body;
  try {
    body = JSON.parse(e.postData.contents);
  } catch (err) {
    return reply_({ ok: false, error: 'bad_request' });
  }
  if (!body || typeof body !== 'object') return reply_({ ok: false, error: 'bad_request' });

  // 1. Authenticate first, before looking at anything else. Fail closed.
// Accept both the current and a new secret for temporary dual-secret rotation.
  var props = PropertiesService.getScriptProperties();
  var oldSecret = props.getProperty('CONTACT_SECRET');
  var secret = body.secret;
  if (!secret || typeof secret !== 'string' || !safeEqual_(secret, oldSecret)) {
    // Also accept the new secret temporarily (if set in a second property)
    var newSecret = props.getProperty('CONTACT_SECRET_NEW');
    if (!newSecret || !safeEqual_(secret, newSecret)) {
      return reply_({ ok: false, error: 'unauthorized' });
    }
  }

  // 2. Validate and bound. The website already did; this is the second wall.
  var submissionId = text_(body.submissionId, 20);
  var name = text_(body.name, LIMITS.name);
  var email = text_(body.email, LIMITS.email);
  var phone = text_(body.phone, LIMITS.phone);
  var businessCategory = text_(body.businessCategory, LIMITS.category);
  var service = text_(body.service, LIMITS.service);
  var consent = text_(body.consent, LIMITS.consent);
  var leadStatus = text_(body.leadStatus, LIMITS.status);
  var message = text_(body.message, LIMITS.message);
  var phoneDigits = phone.replace(/\D/g, '');
  if (!SUBMISSION_ID.test(submissionId) || !name || !EMAIL.test(email) ||
      message.length < 2 || body.source !== SOURCE ||
      (businessCategory && BUSINESS_CATEGORIES.indexOf(businessCategory) === -1) ||
      (service && SERVICES_REQUIRED.indexOf(service) === -1) ||
      (phone && (phoneDigits.length < 7 || phoneDigits.length > 15)) ||
      (consent !== 'Yes — ' + CONSENT_VERSION && consent !== 'Yes — ' + CONSENT_VERSION_LEGACY) ||
      leadStatus !== 'New') {
    return reply_({ ok: false, error: 'invalid' });
  }
  var values = [
    submissionId,
    text_(body.submittedAt, 40) || new Date().toISOString(),
    name,
    text_(body.businessName, LIMITS.businessName),
    email,
    phone,
    businessCategory,
    service,
    message,
    text_(body.landingPage, LIMITS.path),
    text_(body.referrer, LIMITS.referrer),
    text_(body.utmSource, LIMITS.utm),
    text_(body.utmMedium, LIMITS.utm),
    text_(body.utmCampaign, LIMITS.utm),
    consent,
    leadStatus,
    SOURCE
  ];

  // 3. One writer at a time, so concurrent enquiries cannot land on the same row
  //    and a retry cannot race its own first attempt past the duplicate check.
  var lock = LockService.getScriptLock();
  try {
    lock.waitLock(10000);
  } catch (err) {
    return reply_({ ok: false, error: 'busy' });
  }

  try {
    var sheet = getSheet_(props);
    if (!sheet) return reply_({ ok: false, error: 'no_sheet' });

    // Refuse to write if the columns are not what we expect: a moved or renamed
    // column would otherwise put emails under "Message".
    var head = sheet.getRange(1, 1, 1, HEADERS.length).getValues()[0];
    for (var i = 0; i < HEADERS.length; i++) {
      if (String(head[i]).trim() !== HEADERS[i]) return reply_({ ok: false, error: 'schema' });
    }

    // Idempotency: the same submission id is stored once. A retry gets the existing row.
    var existing = sheet.getRange(2, COL.id, Math.max(sheet.getLastRow() - 1, 1), 1)
      .createTextFinder(submissionId).matchEntireCell(true).findNext();
    if (existing) return reply_({ ok: true, row: existing.getRow(), duplicate: true });

    var row = sheet.getLastRow() + 1;
    var range = sheet.getRange(row, 1, 1, HEADERS.length);
    // Plain-text format BEFORE writing, so a value that starts with = + - or @
    // is stored as text and can never be evaluated as a formula.
    range.setNumberFormat('@');
    range.setValues([values]);
    SpreadsheetApp.flush();

    // Read back: success means the row is really there, not merely that no
    // exception was thrown.
    var written = sheet.getRange(row, 1, 1, HEADERS.length).getValues()[0];
    if (String(written[COL.id - 1]) !== submissionId ||
        String(written[COL.email - 1]) !== email ||
        String(written[COL.source - 1]) !== SOURCE) {
      return reply_({ ok: false, error: 'verify' });
    }

    notify_(props, values, row);
    return reply_({ ok: true, row: row });
  } catch (err) {
    return reply_({ ok: false, error: 'internal' });
  } finally {
    lock.releaseLock();
  }
}

// Best effort. The enquiry is already safely stored, so a mail failure must never
// turn into a failure reply (the visitor would retry and see a duplicate).
function notify_(props, v, row) {
  var to = props.getProperty('NOTIFY_EMAIL');
  if (!to) return;
  try {
    MailApp.sendEmail({
      to: to,
      subject: 'New website enquiry ' + v[0],
      body: 'A new enquiry reached the Website Enquiries tab (row ' + row + ').\n\n' +
        'Name: ' + v[2] + '\nBusiness: ' + v[3] + '\nCategory: ' + v[6] + '\nService: ' + v[7] + '\n\n' +
        'Open the sheet for the message and contact details.'
    });
  } catch (err) {
    // Swallowed deliberately; see above.
  }
}
