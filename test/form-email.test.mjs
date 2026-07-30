import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
  buildContactEmail,
  buildToolingQuestionnaireEmail,
  CONTACT_FORM_RECIPIENT,
  TOOLING_FORM_RECIPIENT,
} from '../src/lib/formEmail.ts';

function makeFormData(fields) {
  const formData = new FormData();
  for (const [name, value] of Object.entries(fields)) {
    formData.set(name, value);
  }
  return formData;
}

test('contact form email trims fields and routes to the configured recipient', () => {
  const payload = buildContactEmail(
    makeFormData({
      name: '  Jane Doe  ',
      company: '  Example Auto  ',
      country: '  US  ',
      product: '  Automotive  ',
      email: '  jane@example.com  ',
      phone: '  555-0100  ',
      message: '  Please send equipment details.  ',
    }),
  );

  assert.deepEqual(
    {
      to: payload?.to,
      subject: payload?.subject,
      replyTo: payload?.replyTo,
    },
    {
      to: CONTACT_FORM_RECIPIENT,
      subject: 'Glasstech Website Inquiry from Jane Doe',
      replyTo: 'jane@example.com',
    },
  );
  assert.match(payload.text, /Name: Jane Doe/);
  assert.match(payload.text, /Company: Example Auto/);
  assert.match(payload.text, /Product Line: Automotive/);
  assert.match(payload.text, /Message:\nPlease send equipment details\./);
});

test('contact form email rejects blank required fields after trimming', () => {
  const payload = buildContactEmail(
    makeFormData({
      name: 'Taylor',
      company: 'Example Auto',
      country: 'US',
      email: '   ',
      phone: '555-0100',
    }),
  );

  assert.equal(payload, null);
});

test('tooling questionnaire email includes supplied optional sections and omits blank optional fields', () => {
  const payload = buildToolingQuestionnaireEmail(
    makeFormData({
      contact: '  Sam Tooling  ',
      partName: '  Windshield Bracket  ',
      modelName: '  Model X  ',
      customer: '  Example Glass  ',
      phone: '  555-0199  ',
      fax: '   ',
      email: '  sam@example.com  ',
      location: '  Toledo, OH  ',
      furnaceNumber: '  F-42  ',
      glassThickness: '  4 mm  ',
      standoffPins: '  Customer fixture notes.  ',
      mathFormat: '  IGES  ',
      surfaceType: '  Exterior  ',
      mathNotes: '  Include datum references.  ',
    }),
  );

  assert.equal(payload?.to, TOOLING_FORM_RECIPIENT);
  assert.equal(payload?.subject, 'Glasstech Tooling Questionnaire from Sam Tooling');
  assert.equal(payload?.replyTo, 'sam@example.com');
  assert.match(payload.text, /Part Name: Windshield Bracket/);
  assert.match(payload.text, /Glass Thickness: 4 mm/);
  assert.match(payload.text, /III\. CUSTOMER GLASS CHECKING FIXTURES\n-{35}\nCustomer fixture notes\./);
  assert.match(payload.text, /Required Math Data Format: IGES/);
  assert.match(payload.text, /Data Represents: Exterior/);
  assert.match(payload.text, /Notes:\nInclude datum references\./);
  assert.doesNotMatch(payload.text, /Fax Number:/);
  assert.doesNotMatch(payload.text, /Hole Diameter:/);
});

test('tooling questionnaire email rejects missing required fields', () => {
  const payload = buildToolingQuestionnaireEmail(
    makeFormData({
      contact: 'Sam Tooling',
      partName: 'Windshield Bracket',
      modelName: 'Model X',
      customer: 'Example Glass',
      phone: '555-0199',
      email: 'sam@example.com',
      location: '',
      furnaceNumber: 'F-42',
    }),
  );

  assert.equal(payload, null);
});
