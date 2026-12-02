import type { PolicyBaseline } from "./baselines";

/**
 * Source-bound starter text, never an adopted school policy.
 * S = KNS Student Handbook, Builder Edition v1.0 (12 August 2026).
 * T = KNS Staff Handbook, Constitutional Edition v3.0 (12 August 2026).
 * B = KNS Operating System Master Blueprint v1.0 (September 2026).
 * The later approved six-stage HQLS implementation supersedes the old seven-stage sequence.
 * Exact dates, fees, dress/device rules and employee benefits are school-specific.
 */
type HandbookPolicy = Partial<PolicyBaseline> & { source: string };
const studentCode = [
  "I am a human in formation, not a score, label or problem to manage.",
  "I attempt before I ask to be rescued.",
  "I ask questions and make my thinking visible.",
  "I can disagree without disrespect.",
  "I protect the dignity of others, especially when they are wrong or vulnerable.",
  "I own my choices and repair harm when I cause it.",
  "I accept fair consequences and use reflection to grow.",
  "I use grades as information, not identity.",
  "I use tools — including AI — to support thinking, not replace it.",
  "I practise until capability becomes visible.",
  "I build real things that create value for real people.",
  "I lead through responsibility, not title or noise.",
  "I tell the truth when I make mistakes.",
  "I seek help when safety or dignity is threatened.",
  "I aim to leave people, projects and places stronger than I found them.",
];
const staffCode = [
  "Human dignity comes before convenience.",
  "Human formation comes before performance theatre.",
  "HQLS is the learning law, not an optional teaching style.",
  "Structure and rightful authority outrank personal preference.",
  "Evidence outranks assumption; important decisions are documented.",
  "The teacher owns the process; the learner owns the thinking.",
  "Protect productive struggle; do not rescue merely because struggle is uncomfortable.",
  "Full explanation follows meaningful effort.",
  "Reflection completes learning and serious correction.",
  "Discipline forms responsibility; it never exists to humiliate or release adult frustration.",
  "Use calm, institutional language — especially under pressure.",
  "Feedback addresses decisions, evidence and alignment, not personality or worth.",
  "Parents are partners; pressure does not rewrite pedagogy, discipline or constitutional boundaries.",
  "Support is available; growth is expected; persistent misalignment has consequences.",
  "Money, partnerships and growth never outrank dignity or learning integrity.",
  "No founder, leader, teacher or staff member is allowed to become the system.",
];
export const HANDBOOK_POLICIES: Readonly<Record<string, HandbookPolicy>> = {
  "CUL-P01": {
    source: "Student Handbook §§3, 6–7, 10–11, 24, 26; Staff Handbook §7",
    purpose: "Develop self-regulation, judgement, responsibility, repair and better choices rather than fear, humiliation or adult frustration.",
    scope: "Learners, Guides, sectional leaders and school leadership in lessons, shared spaces and school activities.",
    principles: ["Dignity is not a reward for good behaviour; it is a standard.", "Mistakes are allowed. Avoiding responsibility is not.", "Respect does not mean silence; it means responsibility in speech and action."],
    policyStatements: [
      "Student Covenant: attempt before being told; think aloud when unsure; engage honestly and reflect on mistakes and growth.",
      "Speak respectfully, listen, disagree without disrespect and protect the dignity of peers.",
      "Own your actions, repair harm, accept fair consequences and learn from correction.",
      "Pause → Ownership → Consequence → Reflection: interrupt calmly; establish what happened, the expectation affected and who was impacted; apply a related proportionate consequence; reflect and recommit.",
      "Learners may explain themselves, express emotions and ask for clarification without ridicule.",
      "Minor incidents include incomplete work, low-level disruption, dress-code slips and talking during instruction. Moderate incidents include repeated minor issues, disrespectful language, intentional disruption and skipping assigned responsibilities.",
      "Major incidents include bullying, fighting or violence, harassment, academic dishonesty, theft and vandalism.",
      "Moderate and major incidents require reflection, accountability, repair where appropriate and appropriate family involvement.",
      "The Student Builder Code follows:",
      ...studentCode,
    ],
    rolesResponsibilities: ["Guide/Tutor: handle and document minor incidents and restore learning.", "Sectional Promoter: review moderate or repeated incidents and involve family when required.", "School Guardian: handle major incidents with formal documentation; severe cases require the rightful higher authority.", "Learner: tell the truth, explain what happened, own choices and repair harm."],
    rules: [
      "Disrupted learning should lead to restoration of learning time; damage may require appropriate repair or replacement; disrespect should lead to relationship repair.",
      "Detention must include reflection, repair and recommitment, not merely sitting or suffering.",
      "Verbal correction, written warning, restorative action, parent meeting and proportionate formal consequences follow documented authority.",
      "No public shaming, ridicule, sarcasm, collective punishment, fear-based silence, anger-driven correction or random/unrelated punishment.",
      "Suspension or removal for severe matters requires the proper authority and formal review.",
    ],
    exceptions: ["For serious violence, bullying, harassment or immediate danger, protect people immediately and use the safeguarding pathway; routine discipline steps must not delay protection."],
    escalation: ["Guide/Tutor → Sectional Promoter → School Guardian → formal review.", "Serious or repeated misconduct requires leadership involvement, appropriate family involvement and documented follow-up."],
    recordsEvidence: ["Behaviour incident record; learner explanation; consequence and restorative action; reflection/recommitment; parent contact and follow-up; formal review where required."],
  },
  "CUL-P02": {
    source: "Student Handbook §§16, 18; KNS Operating Blueprint §§4.7, 8 System 06",
    purpose: "Develop leadership through initiative, responsibility, teamwork, useful contribution and student representation.",
    scope: "Builders Council, student leaders, classes and approved student-led activities.",
    principles: ["Leadership is evidence of responsibility, not a badge, popularity or noise."],
    policyStatements: ["The Builders Council is the formal student leadership and student-voice structure, not part of staff management authority.", "Students organise useful work, share responsibility, listen, coordinate and solve problems with others."],
    rules: ["Take initiative without taking over everything; share responsibility and give others room to contribute.", "Student leadership cannot humiliate, control or abandon people."],
  },
  "CUL-P03": {
    source: "Student Handbook §§6, 13, 18, 23",
    purpose: "Protect responsible student voice, participation, disagreement and contribution.",
    scope: "All learners, Guides and school leadership.",
    policyStatements: ["Learners may ask questions, explain incomplete ideas, disagree respectfully and raise concerns about a peer, teacher or decision.", "Move from complaint to contribution: define the problem, understand who it affects, propose a practical next step and build with others."],
    rules: ["Do not insult, mock, intimidate, shout over others, spread rumours or refuse responsibility merely because you disagree."],
    escalation: ["Normal concerns: Guide/Tutor → Sectional Promoter → School Guardian → formal review.", "For safety, abuse, violence, bullying or serious dignity concerns, seek a trusted adult or School Guardian immediately."],
  },
  "ACD-P01": {
    source: "Student Handbook §§4–7; Staff Handbook §§4–5; November 29–December 1, 2026 HQLS six-stage revision",
    purpose: "Protect meaningful learning, productive struggle, responsibility transfer and reflection across the approved curriculum.",
    scope: "Curriculum, schemes, lesson preparation, delivery and learning recovery.",
    principles: ["The teacher owns the process; the learner owns the thinking.", "Confusion is acceptable; hopelessness is not.", "Learning is a lasting change in understanding, judgement, action and response, not recall alone."],
    policyStatements: ["Use the current six-stage HQLS sequence: Awakening → Exploration → Micro-Illumination → First Trial → Full Illumination → Reflection/Integration.", "Full explanation follows meaningful effort; the earlier separately timed second trial is no longer a required stage.", "Use the approved curriculum and scheme, plan purposeful struggle and preserve thinking, dignity and reflection."],
    rules: ["No full explanation before meaningful first struggle; offer guardrails rather than abandonment.", "Intervene when hopelessness, safety or dignity is threatened.", "Do not suspend HQLS for examinations, inspections or convenience."],
  },
  "ACD-P02": {
    source: "Student Handbook §§8, 19, 22; Staff Handbook §6; November 2026 KSI assessment workflow",
    purpose: "Use assessment to reveal mastery, reasoning, practical capability and growth while protecting academic integrity.",
    scope: "All formative and summative assessments, examinations, projects, reflection and result publication.",
    principles: ["Assessment is a mirror, not a hammer.", "Grades are information, not identity."],
    policyStatements: ["The four assessed modes are Objective, Subjective, Critical Thinking and Project; reflection is part of learning evidence.", "Critical-thinking tasks may use Reality Simulation, Imperfect Choice, Hidden Problem, Creation and Crisis.", "Assessment measures reasoning and understanding, not recall alone; results inform instruction and support.", "Official results undergo authorised human review before publication; CBT scores feed the same score record as other modes where used."],
    rules: ["Do not use marks as punishment or label learners by scores.", "Complete independent tasks honestly; unauthorised copying or presenting AI output as personal work is academic dishonesty.", "Follow the approved examination schedule and task-specific instructions; exams must not replace the learning mission.", "The current school-approved grading and assessment notices determine operational score rules."],
  },
  "ACD-P03": {
    source: "Staff Handbook §§5–6, 14; KNS Operating Blueprint System 03",
    purpose: "Develop aligned Guides and ensure academic deviations are detected and recovered early.",
    policyStatements: ["Observe evidence of HQLS fidelity, professional conduct, response to coaching and contribution to culture.", "Give specific, timely, evidence-based feedback; correct practice, not personality.", "Track undelivered or unmastered intended learning as academic debt until recovered and verified."],
    rules: ["Observation informs coaching and correction rather than public comparison or humiliation.", "Do not reuse an obsolete seven-stage observation score threshold without current approval."],
  },
  "LPI-P01": {
    source: "Student Handbook §9; KNS Operating Blueprint System 04",
    purpose: "Ensure no learner falls through the cracks and evidence leads to a clear support action, not a label.",
    principles: ["Diagnosis before intervention.", "Recovery before abandonment.", "A report describes evidence and next steps, not a child's worth."],
    policyStatements: ["Use Observe → Detect → Diagnose → Intervene → Monitor → Reassess → Close/Escalate → Learn.", "Separate observed evidence, detected patterns, possible interpretation, recommended action and insufficient evidence.", "Educational diagnosis is not a medical, psychiatric or psychological diagnosis.", "Describe strengths and challenges; provide actionable school, student and family support; include Builder Growth Direction when supported."],
    rules: ["Human review is required before a final parent-facing diagnosis.", "Keep educational evidence private and share only with authorised people.", "Green, amber, red and critical indicators describe case/support needs, not children's identities."],
  },
  "LPI-P02": {
    source: "Student Handbook §22; KNS Operating Blueprint System 04",
    purpose: "Base progression on documented evidence, support and recovery rather than labels or one isolated result.",
    policyStatements: ["Use the approved progression decision and term learner review; diagnose barriers and plan recovery when needed.", "Underperformance should lead to feedback, correction, further attempts where possible and reflection."],
    rules: ["Apply the school's approved promotion criteria; do not invent a numeric pass threshold from old handbooks."],
  },
  "SAF-P01": {
    source: "Student Handbook §§6, 12, 23; Staff Handbook §§7, 16; KNS Operating Blueprint safeguarding pathway",
    purpose: "Protect children from abuse, violence, bullying, harassment and dignity violations.",
    principles: ["Safety and dignity override routine.", "Dignity remains protected during investigation."],
    policyStatements: ["Adults must not humiliate, intimidate, exploit, harass or abuse students.", "Learners may report danger, unsafe secrets, bullying or adult misconduct to a trusted adult or another authorised leader.", "Serious violence, abuse, bullying or harassment requires immediate protective action and leadership escalation."],
    rules: ["Do not delay immediate protection to complete ordinary reporting steps.", "Do not join, film for entertainment or crowd dangerous incidents; seek adult help.", "Use the school's protected safeguarding pathway; do not route a concern through an implicated person."],
    escalation: ["Seek immediate help from a trusted adult or School Guardian; use the designated safeguarding route and required external referral."],
  },
  "SAF-P02": {
    source: "Student Handbook §§6, 12; Staff Handbook §§5, 7, 18",
    purpose: "Protect learner dignity and professional adult–student boundaries.",
    policyStatements: ["Adult authority is stewardship, not ownership; correction is calm, respectful and responsibility-based.", "Adults must not humiliate, intimidate, exploit, harass or abuse learners.", "Learners can raise concerns about an adult with another trusted adult or leadership."],
    rules: ["No public humiliation, emotional punishment, collective punishment or retaliation for reporting concerns."],
  },
  "SAF-P03": {
    source: "Student Handbook §§12, 14; Staff Handbook §16",
    purpose: "Protect health, wellbeing and safety during the school day and emergencies.",
    policyStatements: ["Learners report injury, illness, danger or unsafe situations promptly.", "Leadership is calm, visible and decisive in crisis; communications are factual and acknowledge unknowns.", "Protect dignity and safety even during serious incidents."],
  },
  "SAF-P04": {
    source: "Student Handbook §19; October 29, 2025 parent discussion on phones and social media",
    purpose: "Ensure digital tools, devices, internet and AI strengthen thinking without compromising learner safety, attention or ownership.",
    principles: ["Technology should strengthen thinking, not replace it."],
    policyStatements: ["Use AI for explanations after attempting, testing ideas, improving drafts or exploring alternatives when allowed.", "State sources or assistance where required; check and understand information.", "Phones, internet, social media and AI use follow the latest approved school or task instruction."],
    rules: ["Do not use devices to disrupt learning, evade the task or copy answers without understanding.", "Do not submit unauthorised AI output as independent work or hide copied assistance.", "Specific phone collection, sanctions or access restrictions require the current approved device notice; no inherited rule is automatically active."],
  },
  "SAF-P05": {
    source: "Student Handbook §14; November 25–30, 2026 KHP-OS learner attendance decisions",
    purpose: "Ensure safe learner arrival, attendance, supervised movement, collection and exit.",
    policyStatements: ["Arrival is recorded; learners prepare uniform, materials and learning space before protected instruction.", "Follow the current timetable, dress and movement instructions; breaks are supervised and return-to-learning readiness matters.", "Attendance uses morning class-teacher confirmation, afternoon checkout confirmation and an early departure record where implemented.", "School absence is communicated to the family through the approved same-day process."],
    rules: ["Be present and punctual according to the current timetable, bring required materials and follow approved collection and exit instructions.", "Do not leave school without authorised movement or collection arrangements.", "Safety and accountability continue until exit or handover is complete."],
  },
  "HPD-P01": {
    source: "Student Handbook §§1–2, 15–18; KNS Operating Blueprint System 05",
    purpose: "Reveal, train and deploy human potential through discovery, capability, action and contribution.",
    policyStatements: ["Builder traits: Mission-Driven, Solution-Focused, Action-Oriented, Value-Creating and Humanity-Serving.", "Discover identity, strengths, curiosity and values; develop thinking, leadership, money intelligence, craftsmanship and problem-solving; deploy capability to create value.", "Use evidence of exploration, emerging capability, development and demonstrated mastery instead of permanently labelling potential."],
  },
  "HPD-P02": {
    source: "Student Handbook §15; KNS Operating Blueprint System 05",
    purpose: "Develop practical competence, craftsmanship, confidence and visible skill mastery.",
    policyStatements: ["Set a skill goal, practise repeatedly, receive feedback, correct technique, build projects, document progress and present evidence.", "Aim to demonstrate mastery of at least one practical skill during the Builder journey."],
    rules: ["Attendance alone does not prove mastery; learners must produce, perform, solve or create.", "Academy options and schedules follow the latest approved school notice."],
  },
  "HPD-P03": {
    source: "Student Handbook §17; KNS Operating Blueprint System 05",
    purpose: "Make Builder capability visible through real projects, portfolio evidence and defence.",
    policyStatements: ["Five certification components: Mission Declaration; real Builder Project; Skill Mastery; Leadership Evidence; Builder Defence.", "Builder Season: mission selection → project design → project execution → portfolio creation → Builder Defence.", "Projects can be businesses, products, digital solutions, community improvements or social-impact initiatives that create value for real people."],
    rules: ["Document problem, solution, process, results and lessons; demonstrate real execution and explain what comes next."],
  },
  "HPD-P04": {
    source: "Student Handbook §§16, 18; KNS Operating Blueprint System 05",
    purpose: "Develop financial intelligence, entrepreneurship, leadership and responsible value creation.",
    policyStatements: ["Understand value, money decisions, trade-offs, earning, saving and responsible spending.", "Identify a need, design a solution or offer, test with real people, learn from results and improve.", "Contribute to community problems through practical service or solutions."],
  },
  "OPS-P03": {
    source: "Student Handbook §20",
    policyStatements: ["Use classrooms, labs, books, studios, tools and equipment carefully and return them in usable condition.", "Report damage, danger or malfunction honestly; do not conceal damage.", "Appropriate repair or replacement may form part of restorative responsibility."],
  },
  "PAR-P02": {
    source: "Student Handbook §21; Staff Handbook §12; prior parent partnership discussions",
    purpose: "Form a truthful, respectful partnership between school and families in the learner's development.",
    principles: ["Parents are partners in formation, not directors of pedagogy.", "Children are humans in formation whose dignity remains protected."],
    policyStatements: ["Communicate clear evidence of progress, strengths, challenges and actionable support.", "Listen respectfully, clarify facts, identify authority, explain the school's position, escalate unresolved concerns and document material outcomes.", "Payment or external pressure does not purchase different learning, discipline or financial rules."],
    rules: ["Teachers should not privately change formal sanctions or financial rules under pressure.", "Fee and billing conversations go through authorised administration/finance, not students or classroom teachers."],
  },
  "PAR-P03": {
    source: "Staff Handbook §12; Student Handbook §§13, 21",
    purpose: "Resolve parent concerns using evidence, respectful communication and rightful authority.",
    policyStatements: ["Listen → clarify facts → identify governing authority → explain → escalate → document commitments and outcome.", "Criticism is data to examine, not an emergency to react to."],
    rules: ["Do not dismiss legitimate concerns, promise unauthorised exceptions or negotiate away learning and dignity standards."],
  },
  "FIN-P01": {
    source: "Staff Handbook §15; Student Handbook §21; KHP-OS financial approval decisions, November 2026",
    principles: ["Human dignity → learning integrity → system sustainability → responsible growth.", "Money serves the mission; it does not define it."],
    policyStatements: ["Finance/Admin records each accounting period; the School Custodian reviews, returns or approves official financial figures.", "Protect staff dignity, training, planning capacity, learning materials and safety.", "Funding or payment does not buy authority over pedagogy, discipline or culture."],
    rules: ["Approved financial records are controlled; exceptions follow documented authority.", "Do not lower standards, exploit staff or sell shortcuts to earn revenue."],
  },
  "FIN-P02": {
    source: "Student Handbook §21; Staff Handbook §15; earlier KNS fee notices are school-specific",
    purpose: "Manage school fees transparently, sustainably and with respect for learners and families.",
    policyStatements: ["Use the school's latest approved fee schedule, instalment terms, payment deadlines and concessions.", "Families receive clear billing, receipts and outstanding balance information.", "Financial matters are administrative matters; a learner's dignity is protected regardless of family finances."],
    rules: ["Do not use historical KNS amounts, penalties or assessment-access rules as automatic partner-school defaults.", "Only the authorised finance channel handles billing, concessions and payment exceptions; classroom teachers and learners are not collection agents.", "Any restrictions or consequences must be independently reviewed for current legal, safeguarding and educational obligations before adoption."],
  },
  "PEO-P01": {
    source: "Staff Handbook §10; KNS Operating Blueprint System 02",
    policyStatements: ["Hire for alignment and train for skill; assess coachability, self-regulation, respect for dignity, guided struggle and willingness to work inside the shared system.", "Make role mission, owned outcomes, reporting lines, decision rights and KPIs explicit."],
  },
  "PEO-P02": {
    source: "Staff Handbook §§5, 8, 11, 18",
    purpose: "Establish the KAEC Staff Operating Code and professional standards in daily work.",
    policyStatements: [...staffCode],
    rules: ["No gossip, manipulation, humiliation, intimidation or fear-based control.", "Communicate factually and calmly; protect teaching time, learner dignity and confidentiality.", "Correct decisions and practice, not personality or worth."],
  },
  "PEO-P03": {
    source: "Staff Handbook §§5, 10; KNS Operating Blueprint System 02",
    policyStatements: ["Use induction as a real alignment filter; make expectations, observation, coaching and non-negotiables clear early.", "Support staff in learning; alignment is not optional."],
  },
  "PEO-P04": {
    source: "Staff Handbook §13; KNS Operating Blueprint System 02; November 25–30, 2026 attendance workflow",
    policyStatements: ["Protect teaching time and maintain predictable planning, collaboration and recovery rhythms.", "Record attendance on expected working days, including days without lessons; school reporting time, grace and absence escalation are separately configured.", "Use authorised leave, coverage and early departure records; do not penalise staff for days they are not scheduled to work."],
    rules: ["Use current school-approved reporting times, grace periods, escalation thresholds and leave terms rather than former handbook values."],
  },
  "PEO-P05": {
    source: "Staff Handbook §§10, 14",
    policyStatements: ["Evaluate competence and alignment; use observation, feedback, coaching, support, review and consequences where required.", "Skill gaps require coaching, modelling, practice and review; value conflicts require corrective accountability."],
  },
  "PEO-P06": {
    source: "Staff Handbook §§10, 14, 16",
    policyStatements: ["Clear expectation → observation and evidence → feedback and coaching → support and time → review of change → consequence if required.", "Teaching corrective pathway: Level 0 Support; Level 1 Coaching Notice; Level 2 Corrective Coaching Plan; Level 3 Formal Warning; Level 4 Exit."],
    rules: ["Document evidence and allow appropriate response; do not use anger, humiliation or scapegoating.", "Formal sanctions and exit follow proper authority, contractual terms and applicable law."],
  },
  "PEO-P07": {
    source: "Staff Handbook §§10, 17; KNS Operating Blueprint §4, System 02",
    policyStatements: ["Develop internal leaders intentionally; readiness requires judgement, steadiness, HQLS fluency, coaching ability and consistent alignment.", "Document handover and preserve institutional memory; dependency on a few personalities is structural risk."],
  },
  "GOV-P01": {
    source: "Staff Handbook §§8–9, 17; KNS Operating Blueprint §§2–5",
    policyStatements: ["Authority is stewardship, not ownership; roles are functions rather than personal identities.", "Routine decisions occur at the lowest competent level using defined Decide, Approve, Consult and Inform rights.", "Leadership attends to exceptions, risk, deteriorating trends, overdue actions and strategic decisions rather than micromanagement.", "Escalation does not remove ownership."],
  },
  "GOV-P02": {
    source: "Student Handbook §§0, 25–26; Staff Handbook §§0, 17, 19; KNS Operating Blueprint §6",
    purpose: "Maintain a single governed source of current policies, procedures and institutional knowledge.",
    policyStatements: ["Documentation hierarchy: Constitution/Principles → Policies → Playbooks → Protocols/SOPs → Tools.", "Every controlled document has an ID, owner, version, effective date, approver, review date, related processes and change history.", "Review learner guidance lightly each term, deeply annually, and after serious incidents, repeated ambiguity or approved changes.", "Old handbooks, retired slogans, former schedules and unapproved inherited rules are not active authority."],
    rules: ["Propose changes in writing with evidence, obtain designated review, communicate approved versions, train staff and retire superseded versions.", "No silent edits or automatic adoption of a KAEC starter template."],
  },
  "GOV-P03": {
    source: "Student Handbook §§6, 9, 25; KNS Operating Blueprint §3.7",
    policyStatements: ["Educational results, diagnosis, observations and safeguarding information are restricted to authorised people.", "Important decisions and evidence belong to the institution rather than individual memory.", "Current approved sources take precedence over clearly marked archives."],
  },
  "GOV-P08": {
    source: "Staff Handbook §17; KNS Operating Blueprint §3.8–3.9",
    policyStatements: ["Change is proposed in writing, justified with evidence, reviewed by designated system stewards, communicated and explicitly trained.", "Do not alter foundational dignity, responsibility transfer, productive struggle or reflection casually.", "Design recurring processes to operate without personal founder supervision."],
  },
  "IPA-P01": {
    source: "KNS Operating Blueprint §§2–3, 5; Staff Handbook §14",
    policyStatements: ["Role → Responsibility → Process → Task → Evidence → KPI → Exception → Escalation → Resolution → Learning.", "Distinguish planned, in progress, completed, verified and exception states.", "Leadership reviews evidence, exceptions, overdue actions and decisions; an accountable owner remains responsible."],
  },
  "IPA-P02": {
    source: "KNS Operating Blueprint §3; Staff Handbook §§14, 17",
    policyStatements: ["Diagnose before intervention, create recovery opportunities where reasonable and safe, preserve institutional memory and use root-cause analysis for repeated problems.", "Improve the system rather than repeatedly correcting preventable failures."],
  },
};

export function getHandbookPolicy(code: string): HandbookPolicy | undefined {
  return Object.hasOwn(HANDBOOK_POLICIES, code) ? HANDBOOK_POLICIES[code] : undefined;
}
