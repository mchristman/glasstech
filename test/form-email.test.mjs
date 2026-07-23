import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildContactEmail, buildToolingQuestionnaireEmail } from '../src/lib/formEmail.ts';

const FORM_RECIPIENT = 'michael.d.christman@gmail.com';

function formData(entries) {
  const data = new FormData();
  for (const [name, value] of Object.entries(entries)) {
    data.set(name, value);
  }
  return data;
}

test('contact email payload trims values and includes optional product and message fields', () => {
  const payload = buildContactEmail(
    formData({
      name: '  Ada Lovelace  ',
      company: '  Analytical Engines Inc.  ',
      country: '  United Kingdom  ',
      product: '  Automotive  ',
      email: '  ada@example.com  ',
      phone: '  +44 20 0000 0000  ',
      message: '  Please contact me about laminated glass.  ',
    }),
  );

  assert.deepEqual(payload, {
    to: FORM_RECIPIENT,
    subject: 'Glasstech Website Inquiry from Ada Lovelace',
    replyTo: 'ada@example.com',
    text: [
      'Glasstech Website Contact Form',
      '==============================',
      '',
      'Name: Ada Lovelace',
      'Company: Analytical Engines Inc.',
      'Country: United Kingdom',
      'Email: ada@example.com',
      'Phone: +44 20 0000 0000',
      'Product Line: Automotive',
      '',
      'Message:',
      'Please contact me about laminated glass.',
    ].join('\n'),
  });
});

test('contact email payload rejects whitespace-only required fields', () => {
  const payload = buildContactEmail(
    formData({
      name: 'Grace Hopper',
      company: 'Naval Computing',
      country: 'USA',
      email: '   ',
      phone: '+1 555 0100',
    }),
  );

  assert.equal(payload, null);
});

test('tooling questionnaire email payload includes optional specification and math sections', () => {
  const payload = buildToolingQuestionnaireEmail(
    formData({
      contact: '  Katherine Johnson  ',
      partName: '  Windshield tooling  ',
      modelName: '  GT-42  ',
      customer: '  Orbital Glass  ',
      phone: '  +1 555 0101  ',
      fax: '  +1 555 0102  ',
      email: '  katherine@example.com  ',
      location: '  Hampton, VA  ',
      furnaceNumber: '  F-100  ',
      surfaceProbes: '  Probe A1 and A2  ',
      glassThickness: '  4 mm  ',
      fractureStandard: '  ECE R43  ',
      standoffPins: '  Three pins at lower edge  ',
      mathFormat: '  IGES  ',
      surfaceType: '  Inside surface of the glass  ',
      mathNotes: '  Include heater data.  ',
    }),
  );

  assert.equal(payload?.to, FORM_RECIPIENT);
  assert.equal(payload?.subject, 'Glasstech Tooling Questionnaire from Katherine Johnson');
  assert.equal(payload?.replyTo, 'katherine@example.com');
  assert.match(payload?.text ?? '', /Part Name: Windshield tooling/);
  assert.match(payload?.text ?? '', /Fax Number: \+1 555 0102/);
  assert.match(payload?.text ?? '', /Quantity & Location of All Surface Probes: Probe A1 and A2/);
  assert.match(payload?.text ?? '', /Glass Thickness: 4 mm/);
  assert.match(payload?.text ?? '', /Fracture Standard: ECE R43/);
  assert.match(payload?.text ?? '', /III\. CUSTOMER GLASS CHECKING FIXTURES\n-{35}\nThree pins at lower edge/);
  assert.match(payload?.text ?? '', /Required Math Data Format: IGES/);
  assert.match(payload?.text ?? '', /Data Represents: Inside surface of the glass/);
  assert.match(payload?.text ?? '', /Notes:\nInclude heater data\./);
});

test('tooling questionnaire email payload rejects missing required fields', () => {
  const payload = buildToolingQuestionnaireEmail(
    formData({
      contact: 'Katherine Johnson',
      partName: 'Windshield tooling',
      modelName: 'GT-42',
      customer: 'Orbital Glass',
      phone: '+1 555 0101',
      email: 'katherine@example.com',
      location: '',
      furnaceNumber: 'F-100',
    }),
  );

  assert.equal(payload, null);
});
