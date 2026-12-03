import type { PolicyBaseline } from "./baselines";

// Owner-authorised KNS master snapshot: approved policies only, captured 2026-12-03.
// School-local attendance changes are separate unapproved drafts, not network defaults.
export const KAEC_MASTER_POLICY_RELEASE = "2026-12-03";
export const KAEC_MASTER_POLICIES: Readonly<Record<string, PolicyBaseline>> = {
  "ACD-P01": {
    "purpose": "Protect meaningful learning, productive struggle, responsibility transfer and reflection across the approved curriculum.\n\nEnsure the approved curriculum becomes visible, prepared, delivered and independently verified learning activity, with any lost or weak delivery converted into owned academic debt until recovered.",
    "scope": "Curriculum, schemes, lesson preparation, delivery and learning recovery.\n\nTerm academic planning, curriculum/scheme references, teacher deployment reference, weekly curriculum targets, lesson readiness, HQLS delivery, verification and recovery across KNS. KSI remains the lesson/scheme intelligence source and SIS remains the timetable/transaction system where used.",
    "principles": [
      "The teacher owns the process; the learner owns the thinking.",
      "Confusion is acceptable; hopelessness is not.",
      "Learning is a lasting change in understanding, judgement, action and response, not recall alone.",
      "Planned is not Delivered; Delivered is not Verified.",
      "KHP-OS records execution references and outcomes, not duplicate KSI lesson content or a second timetable.",
      "Every delivery stream must point to an approved scheme source and timetable/deployment reference.",
      "The assigned teacher owns preparation and honest delivery status; academic leaders own independent monitoring and verification.",
      "Partial, missed or rejected delivery becomes academic debt and stays visible until recovery evidence is independently verified.",
      "Academic leadership manages exceptions and recovery, not paperwork completion alone."
    ],
    "policyStatements": [
      "Use the current six-stage HQLS sequence: Awakening → Exploration → Micro-Illumination → First Trial → Full Illumination → Reflection/Integration.",
      "Full explanation follows meaningful effort; the earlier separately timed second trial is no longer a required stage.",
      "Use the approved curriculum and scheme, plan purposeful struggle and preserve thinking, dignity and reflection.",
      "Each term has a governed execution baseline before routine delivery begins.",
      "Every class/subject delivery stream identifies the active Teacher assignment, approved scheme reference, timetable reference and expected teaching weeks.",
      "Weekly targets are concise execution references to the approved scheme; KHP-OS does not copy full lesson plans or scheme content from KSI.",
      "A lesson target is marked Ready only with an approved preparation reference such as a KSI lesson or other approved lesson record.",
      "Teachers record full, partial or missed delivery truthfully with evidence/reference where applicable.",
      "Full delivery remains Unverified until reviewed by Sectional Promoter, Academic Inspector, School Guardian or authorised executive authority; a delivering teacher cannot verify their own delivery.",
      "Partial/missed delivery or rejected verification creates academic debt with cause, severity, owner and recovery workflow.",
      "Academic debt closes only after recovery evidence is submitted by the owner and independently verified.",
      "KSI aggregate fidelity may inform monitoring but cannot replace the target-level KHP-OS execution record or independently verify a delivery target."
    ],
    "rolesResponsibilities": [
      "Vision Custodian: sees strategic academic health and material exceptions; does not become the routine lesson checker.",
      "School Guardian: accountable for whole-school academic execution, approves/oversees the academic operating baseline and resolves major blockers.",
      "Academic Inspector: owns curriculum/scheme governance, term academic planning, teacher deployment control, quality monitoring and academic-debt visibility.",
      "Sectional Promoter: monitors section delivery, independently verifies delivery/recovery, records teaching observations and escalates unresolved debt.",
      "Teacher: prepares the assigned target, records actual delivery accurately, owns assigned recovery work and provides evidence.",
      "KSI: source of lesson/scheme/diagnostic intelligence within its own governed product.",
      "SIS/third-party school software: source of timetable/transactional records where applicable; KHP-OS stores the governing reference and execution exception only."
    ],
    "rules": [
      "No full explanation before meaningful first struggle; offer guardrails rather than abandonment.",
      "Intervene when hopelessness, safety or dignity is threatened.",
      "Do not suspend HQLS for examinations, inspections or convenience.",
      "Do not mark a target delivered merely because the week ended or a scheme box was ticked.",
      "Do not let a teacher verify their own delivery or recovery evidence.",
      "Do not copy full KSI lesson content into KHP-OS as a shadow lesson system.",
      "Do not rebuild the school timetable in KHP-OS; store the approved timetable/deployment reference and manage exceptions.",
      "Do not delete or hide academic debt because the term is uncomfortable or behind schedule.",
      "Do not treat a recovery plan as recovery completion; evidence and independent verification are required.",
      "Do not convert KSI aggregate fidelity into an automatic teacher score, sanction or promotion decision."
    ],
    "exceptions": [
      "If KSI is unavailable, use another approved lesson/scheme reference and record the source; KHP-OS execution controls still apply.",
      "If SIS/timetable software is unavailable, a controlled timetable/deployment reference may be recorded manually until the source system is restored.",
      "Emergency closure, security event or approved whole-school disruption may create bulk academic debt; recovery ownership and dates must still be established instead of silently rewriting the plan.",
      "A teacher reassignment during term requires the delivery stream to be formally updated in a later governed deployment workflow; historical delivery evidence must remain attributable to the original actor."
    ],
    "escalation": [
      "Unprepared/blocked lesson → Teacher to Sectional Promoter.",
      "Repeated or material curriculum debt → Sectional Promoter to Academic Inspector.",
      "Cross-section, staffing or timetable blocker → Academic Inspector to School Guardian.",
      "Whole-school/strategic academic delivery risk → School Guardian to Vision Custodian.",
      "Critical operating exception → Universal Issue Engine using the required severity and reporting route."
    ],
    "recordsEvidence": [
      "Academic term baseline",
      "Delivery-stream record with scheme/timetable references",
      "Weekly target record",
      "Lesson readiness reference",
      "Delivery note/evidence reference",
      "Independent verification record",
      "Academic debt and recovery record",
      "Linked issue/escalation where used",
      "Teaching observation/follow-up record",
      "Academic event audit trail"
    ],
    "source": "KNS approved policy ACD-P01, revision 5; master snapshot 3 December 2026. Adapt local terms before school approval."
  },
  "ACD-P02": {
    "purpose": "Use assessment to reveal mastery, reasoning, practical capability and growth while protecting academic integrity.\n\nEnsure every KNS assessment and examination is valid, moderated, operationally ready, fairly administered, traceable, protected from hidden manipulation and cleanly reconciled at academic close-out.",
    "scope": "All formative and summative assessments, examinations, projects, reflection and result publication.\n\nInternal continuous assessment, mid-term/terminal/mock/practical assessment, external examinations, assessment moderation, examination readiness, academic-integrity concerns, result-correction governance and term academic close-out. SIS/CBT remains the authoritative marks/results record.",
    "principles": [
      "Assessment is a mirror, not a hammer.",
      "Grades are information, not identity.",
      "Assessment should measure the intended learning, not surprise learners with unrelated content.",
      "Assessment generation and assessment approval are different responsibilities; KSI/AI may assist creation but cannot self-authorise use.",
      "The person who submits an assessment package cannot moderate/approve that same package.",
      "Exam readiness is proven through owned controls and evidence, not verbal assurance.",
      "An integrity allegation is not a finding; evidence and the learner/staff explanation are considered before an academic-integrity decision.",
      "Academic consequences and staff/behavioural sanctions are separate governed decisions; serious staff integrity matters route to O10/People or another competent process.",
      "A result correction is never a silent edit: request, approval, external SIS/CBT implementation reference and independent verification are preserved.",
      "KHP-OS never becomes the mark book, CBT engine or result database.",
      "External examination-body rules remain authoritative where they apply.",
      "A term is not academically closed merely because report cards were printed; delivery, assessment, learner support, integrity exceptions and carry-over must be reconciled."
    ],
    "policyStatements": [
      "The four assessed modes are Objective, Subjective, Critical Thinking and Project; reflection is part of learning evidence.",
      "Critical-thinking tasks may use Reality Simulation, Imperfect Choice, Hidden Problem, Creation and Crisis.",
      "Assessment measures reasoning and understanding, not recall alone; results inform instruction and support.",
      "Official results undergo authorised human review before publication; CBT scores feed the same score record as other modes where used.",
      "Assessment packages reference an approved source and blueprint/specification; question/mark content remains in KSI/SIS/CBT/external systems.",
      "Internal assessment cycles require moderated approved package(s), no unresolved created package and at least one mandatory readiness control before Ready status.",
      "External examination cycles require a resolved mandatory external-registration control before Ready status.",
      "Readiness owners submit evidence; Academic Inspector/School Guardian independently verifies, while only School Guardian may accept a documented readiness exception.",
      "Learner/staff integrity cases require specific evidence and a recorded representation/explanation before decision; critical cases require School Guardian decision.",
      "Substantiated high/critical staff integrity cases require a separate People/O10/external-process reference when employment/conduct action may follow.",
      "Result-correction requester cannot approve their own request; implementation occurs in SIS/CBT/external system; verification is independent of requester, approver and implementer.",
      "Academic Inspector prepares term close-out; School Guardian independently approves and closes the term.",
      "Open P2 academic debt requires an institutional issue/escalation reference before close-out; any remaining debt or learner-support case requires an explicit carry-over reference."
    ],
    "rolesResponsibilities": [
      "Teacher: prepares/submits assessment package for assigned stream, owns assigned readiness work, may report integrity concern and request result correction; cannot self-moderate or unilaterally change official results.",
      "Sectional Promoter: coordinates readiness/integrity evidence and supports moderation/administration within section authority.",
      "Academic Inspector: owns assessment governance, moderation, readiness verification, integrity review, result-correction approval and academic close-out preparation.",
      "School Guardian: accepts readiness exceptions, decides critical integrity matters, independently approves term close-out and closes the academic term.",
      "Vision Custodian: receives strategic/aggregate academic-assurance visibility; routine marks/results and learner integrity details are not a default executive working surface.",
      "SIS/CBT/KSI/external exam platform owners: remain authoritative for question/score/result content according to their system purpose."
    ],
    "rules": [
      "Do not use marks as punishment or label learners by scores.",
      "Complete independent tasks honestly; unauthorised copying or presenting AI output as personal work is academic dishonesty.",
      "Follow the approved examination schedule and task-specific instructions; exams must not replace the learning mission.",
      "The current school-approved grading and assessment notices determine operational score rules.",
      "Never store duplicate learner marks/result values in the O15 governance tables.",
      "Never use a KSI/AI-generated assessment merely because it was generated; it still requires the governed moderation route.",
      "Never allow an assessment submitter to approve their own package.",
      "Never mark an exam cycle Ready with no mandatory readiness control or with unresolved mandatory controls.",
      "Never treat a reported integrity incident as proven before evidence and subject representation are recorded.",
      "Never use academic-integrity workflow as a shortcut around O10/People accountability for staff conduct.",
      "Never silently edit a result or call a correction complete before the SIS/CBT implementation reference is independently verified.",
      "Never allow the same person to request, approve/implement and verify a result correction.",
      "Never close the term with unresolved high/critical integrity cases or result-correction workflows.",
      "Never use fees/payment status to alter academic scores/results or integrity decisions."
    ],
    "exceptions": [
      "External examination-body procedures may replace internal package moderation where KNS does not author/control the examination; readiness/registration/invigilation obligations still remain governed.",
      "A School Guardian may accept a readiness exception only with reason and authority/mitigation reference; this does not waive external regulatory requirements.",
      "Where an integrity matter includes safeguarding, criminal, data-security or employment dimensions, preserve the academic evidence and route the other dimension to its competent process without attempting to adjudicate it here.",
      "A term may carry unresolved academic debt/support only with the explicit carry-over/escalation reference required by close-out controls."
    ],
    "escalation": [
      "Assessment validity/moderation problem → Academic Inspector.",
      "Unresolved examination readiness or accepted exception → School Guardian.",
      "Critical academic-integrity matter → School Guardian; serious staff conduct/employment implication → O10/People/external competent route.",
      "Suspected external-exam malpractice/regulatory breach → applicable examination authority and School Guardian.",
      "Result-correction dispute or control failure → Academic Inspector then School Guardian; system implementation issue → SIS/CBT owner.",
      "Open P2 academic debt/systemic delivery blocker → O4 Issue Engine/School Guardian.",
      "Repeated integrity/readiness/correction patterns → Institutional Performance review."
    ],
    "recordsEvidence": [
      "Assessment-cycle and package references, source/blueprint references and moderation audit.",
      "Exam-readiness controls, ownership, evidence, verification and accepted-exception reference.",
      "Integrity case, evidence, subject representation, academic decision and linked competent-process reference.",
      "Result-correction request, approval/rejection, external result reference, SIS/CBT implementation reference and independent verification.",
      "Academic close-out summaries, carry-over/escalation reference, evidence and approval history.",
      "Assessment/assurance event audit trail."
    ],
    "source": "KNS approved policy ACD-P02, revision 3; master snapshot 3 December 2026. Adapt local terms before school approval."
  },
  "ACD-P03": {
    "purpose": "Develop aligned Guides and ensure academic deviations are detected and recovered early.\n\nMake teaching quality, curriculum progress and recovery visible through proportionate observation and evidence without turning academic monitoring into surveillance or a hidden ranking system.",
    "scope": "Lesson/programme monitoring, teaching-quality observation, curriculum progress review, missed-learning recovery and academic exceptions.",
    "principles": [
      "Monitoring exists to protect learner experience and strengthen teaching, not to manufacture a league table of teachers.",
      "Observation is evidence about a specific lesson/practice at a point in time; it is not a diagnosis of character or competence by itself.",
      "Micro, Development and QA observations have different purposes and should be proportionate.",
      "Strengths are recorded alongside improvement areas.",
      "Required improvement action has an owner/date and closes only after follow-up evidence is verified.",
      "Repeated patterns may inform O9 performance/development, but no observation creates automatic discipline."
    ],
    "policyStatements": [
      "Observe evidence of HQLS fidelity, professional conduct, response to coaching and contribution to culture.",
      "Give specific, timely, evidence-based feedback; correct practice, not personality.",
      "Track undelivered or unmastered intended learning as academic debt until recovered and verified.",
      "Sectional Promoters and Academic Inspector monitor delivery exceptions and sample teaching quality.",
      "Observation records identify concrete evidence, strengths, improvement area and required follow-up where needed.",
      "Observed teachers can see and respond to assigned follow-up through evidence.",
      "The observed teacher cannot verify their own follow-up.",
      "Academic debt is reviewed by age, cause, section/subject pattern and recovery status rather than only by total count.",
      "KHP-OS may escalate a material academic-debt record into the Universal Issue Engine; this does not create a disciplinary case automatically.",
      "Any conduct concern requiring accountability must use the separate O10 process with its notice/response/evidence safeguards."
    ],
    "rolesResponsibilities": [
      "School Guardian: oversees whole-school quality trends and material academic exceptions.",
      "Academic Inspector: owns teaching-quality framework, monitoring rhythm and systemic improvement.",
      "Sectional Promoter: conducts proportionate monitoring/observations, verifies recovery and supports teachers.",
      "Teacher: participates in observation, submits required follow-up evidence and uses feedback for improvement.",
      "Vision Custodian: reviews strategic patterns and institutional risks, not routine observation notes."
    ],
    "rules": [
      "Observation informs coaching and correction rather than public comparison or humiliation.",
      "Do not reuse an obsolete seven-stage observation score threshold without current approval.",
      "Never publish teacher rankings from observation records.",
      "Never use a single observation, KSI aggregate or curriculum-debt count as an automatic disciplinary trigger.",
      "Never let an observer fabricate delivery evidence on behalf of the teacher.",
      "Never close academic debt without recovery evidence and independent verification.",
      "Never confuse learner misunderstanding with teacher misconduct; diagnose the operational/teaching issue before routing to People accountability."
    ],
    "exceptions": [
      "Safeguarding/professional-boundary concern observed during teaching → stop ordinary quality workflow and use restricted safeguarding route.",
      "Immediate safety/facility blocker → Universal Issue Engine/campus-safety route first; academic recovery follows after safety is stabilised.",
      "Where no follow-up action is required, observation may close as an evidence record without manufacturing a task."
    ],
    "escalation": [
      "Repeated teaching-quality gap → Academic Inspector and O9 coaching/development where appropriate.",
      "Persistent academic debt → Academic Inspector then School Guardian.",
      "Strategic/systemic curriculum-delivery failure → School Guardian to Vision Custodian.",
      "Safeguarding or serious conduct concern → specialised restricted process, not academic observation workflow."
    ],
    "recordsEvidence": [
      "Observation record and evidence",
      "Follow-up action/evidence where required",
      "Curriculum progress dashboard",
      "Academic debt/recovery register",
      "Linked operational issue/escalation where used",
      "Term/section monitoring review"
    ],
    "source": "KNS approved policy ACD-P03, revision 2; master snapshot 3 December 2026. Adapt local terms before school approval."
  },
  "CUL-P01": {
    "purpose": "Develop self-regulation, judgement, responsibility, repair and better choices rather than fear, humiliation or adult frustration.\n\nCreate a student culture in which responsibility, dignity, restoration and contribution replace fear-based discipline.",
    "scope": "Learners, Guides, sectional leaders and school leadership in lessons, shared spaces and school activities.\n\nStudent expectations, everyday correction, behaviour incidents, restorative response and repeated/serious misconduct.",
    "principles": [
      "Dignity is not a reward for good behaviour; it is a standard.",
      "Mistakes are allowed. Avoiding responsibility is not.",
      "Respect does not mean silence; it means responsibility in speech and action.",
      "Builders take responsibility for impact and repair.",
      "Correction should protect learning, dignity and community.",
      "Consequences may exist without humiliation.",
      "Behaviour systems should help learners grow in self-governance."
    ],
    "policyStatements": [
      "Student Covenant: attempt before being told; think aloud when unsure; engage honestly and reflect on mistakes and growth.",
      "Speak respectfully, listen, disagree without disrespect and protect the dignity of peers.",
      "Own your actions, repair harm, accept fair consequences and learn from correction.",
      "Pause → Ownership → Consequence → Reflection: interrupt calmly; establish what happened, the expectation affected and who was impacted; apply a related proportionate consequence; reflect and recommit.",
      "Learners may explain themselves, express emotions and ask for clarification without ridicule.",
      "Minor incidents include incomplete work, low-level disruption, dress-code slips and talking during instruction. Moderate incidents include repeated minor issues, disrespectful language, intentional disruption and skipping assigned responsibilities.",
      "Major incidents include bullying, fighting or violence, harassment, academic dishonesty, theft and vandalism.",
      "Moderate and major incidents require reflection, accountability, repair where appropriate and appropriate family involvement.",
      "The Student Builder Code follows:",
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
      "KNS clearly teaches its culture expectations.",
      "Minor behaviour is corrected at the lowest appropriate level.",
      "Significant or repeated behaviour is documented and receives structured response.",
      "Restorative action asks what happened, who or what was affected, what responsibility exists and what repairs/prevents recurrence."
    ],
    "rolesResponsibilities": [
      "Guide/Tutor: handle and document minor incidents and restore learning.",
      "Sectional Promoter: review moderate or repeated incidents and involve family when required.",
      "School Guardian: handle major incidents with formal documentation; severe cases require the rightful higher authority.",
      "Learner: tell the truth, explain what happened, own choices and repair harm.",
      "Teacher: manages everyday classroom expectations and immediate correction.",
      "Sectional Promoter: handles repeated/significant section concerns.",
      "School Guardian: handles serious or persistent school-level behaviour.",
      "Safeguarding Lead/pathway takes precedence where a concern becomes safeguarding."
    ],
    "rules": [
      "Disrupted learning should lead to restoration of learning time; damage may require appropriate repair or replacement; disrespect should lead to relationship repair.",
      "Detention must include reflection, repair and recommitment, not merely sitting or suffering.",
      "Verbal correction, written warning, restorative action, parent meeting and proportionate formal consequences follow documented authority.",
      "No public shaming, ridicule, sarcasm, collective punishment, fear-based silence, anger-driven correction or random/unrelated punishment.",
      "Suspension or removal for severe matters requires the proper authority and formal review.",
      "No humiliating, degrading or retaliatory discipline.",
      "Do not treat every conflict as bullying or safeguarding; classify evidence carefully.",
      "Do not use student leaders as disciplinary authorities over peers.",
      "Repeated patterns require support and accountability, not repeated identical punishment."
    ],
    "exceptions": [
      "For serious violence, bullying, harassment or immediate danger, protect people immediately and use the safeguarding pathway; routine discipline steps must not delay protection.",
      "Immediate protective action may be taken during serious risk; subsequent review must still preserve fairness and documentation."
    ],
    "escalation": [
      "Guide/Tutor → Sectional Promoter → School Guardian → formal review.",
      "Serious or repeated misconduct requires leadership involvement, appropriate family involvement and documented follow-up.",
      "Serious misconduct, persistent patterns, safety risk or safeguarding indicators move to the appropriate higher process."
    ],
    "recordsEvidence": [
      "Behaviour incident record; learner explanation; consequence and restorative action; reflection/recommitment; parent contact and follow-up; formal review where required.",
      "Behaviour incident record.",
      "Restorative response.",
      "Behaviour support plan where required.",
      "Resolution/closure evidence."
    ],
    "source": "KNS approved policy CUL-P01, revision 3; master snapshot 3 December 2026. Adapt local terms before school approval."
  },
  "CUL-P02": {
    "purpose": "Develop leadership through initiative, responsibility, teamwork, useful contribution and student representation.\n\nTo establish the school-wide rules and responsibilities for student leadership & builders council so that the school can build a safe, dignified and accountable student culture that develops responsibility rather than fear.",
    "scope": "Builders Council, student leaders, classes and approved student-led activities.\n\nThis policy applies to learners, staff, classrooms, activities, attendance, student voice, recognition, behaviour response and student leadership. It governs every school activity materially connected to student leadership & builders council.",
    "principles": [
      "Leadership is evidence of responsibility, not a badge, popularity or noise.",
      "Dignity is preserved even when behaviour is corrected.",
      "Responses are proportionate, restorative where appropriate and evidence-based.",
      "Students are taught expectations rather than expected to infer them.",
      "Student voice does not remove adult safeguarding or governance responsibility.",
      "Recognition reinforces contribution, growth, responsibility and school values."
    ],
    "policyStatements": [
      "The Builders Council is the formal student leadership and student-voice structure, not part of staff management authority.",
      "Students organise useful work, share responsibility, listen, coordinate and solve problems with others.",
      "The school will manage student leadership & builders council through a documented, accountable and evidence-based control.",
      "Behaviour expectations are explicit, teachable and consistently applied.",
      "Serious or repeated misconduct follows a documented escalation pathway.",
      "Humiliation, degrading punishment and retaliatory treatment are not acceptable.",
      "Student leadership roles operate with defined authority, review and handover.",
      "Attendance and punctuality concerns are addressed early with learner and family support.",
      "This control is reviewed by the relevant school leader and escalated when material risk emerges."
    ],
    "rolesResponsibilities": [
      "School Guardian: owns implementation of this policy, monitors compliance and initiates review when conditions change.",
      "School/Section leadership: owns culture consistency and serious escalation.",
      "Teachers and staff: model expectations, respond proportionately and document material incidents.",
      "Student leaders: serve within defined authority and are accountable for conduct and handover.",
      "Learners: understand expectations, repair harm where appropriate and participate in constructive voice channels."
    ],
    "rules": [
      "Take initiative without taking over everything; share responsibility and give others room to contribute.",
      "Student leadership cannot humiliate, control or abandon people.",
      "Actions under student leadership & builders council must follow this approved policy and the governing KHP-OS process rather than informal custom.",
      "Material incidents are recorded before they are treated as closed.",
      "Consequences must relate to behaviour, safety, restoration or accountability rather than personal anger.",
      "Student leaders may not exercise disciplinary powers reserved for staff.",
      "Repeated attendance or punctuality patterns require intervention rather than endless isolated warnings."
    ],
    "exceptions": [
      "Immediate safety risks may require temporary removal or restriction before restorative steps occur."
    ],
    "escalation": [
      "Safeguarding concerns leave the ordinary behaviour pathway immediately.",
      "Serious/repeated incidents escalate to the designated school leader with parent communication where appropriate."
    ],
    "recordsEvidence": [
      "Records directly demonstrating compliance with student leadership & builders council.",
      "Culture expectations and induction records.",
      "Incident, restorative action and escalation records.",
      "Recognition records.",
      "Student voice/council records and reviews.",
      "Attendance and punctuality intervention evidence."
    ],
    "source": "KNS approved policy CUL-P02, revision 2; master snapshot 3 December 2026. Adapt local terms before school approval."
  },
  "CUL-P03": {
    "purpose": "Protect responsible student voice, participation, disagreement and contribution.\n\nTo establish the school-wide rules and responsibilities for student voice, recognition & participation so that the school can build a safe, dignified and accountable student culture that develops responsibility rather than fear.",
    "scope": "All learners, Guides and school leadership.\n\nThis policy applies to learners, staff, classrooms, activities, attendance, student voice, recognition, behaviour response and student leadership. It governs every school activity materially connected to student voice, recognition & participation.",
    "principles": [
      "Dignity is preserved even when behaviour is corrected.",
      "Responses are proportionate, restorative where appropriate and evidence-based.",
      "Students are taught expectations rather than expected to infer them.",
      "Student voice does not remove adult safeguarding or governance responsibility.",
      "Recognition reinforces contribution, growth, responsibility and school values."
    ],
    "policyStatements": [
      "Learners may ask questions, explain incomplete ideas, disagree respectfully and raise concerns about a peer, teacher or decision.",
      "Move from complaint to contribution: define the problem, understand who it affects, propose a practical next step and build with others.",
      "The school will manage student voice, recognition & participation through a documented, accountable and evidence-based control.",
      "Behaviour expectations are explicit, teachable and consistently applied.",
      "Serious or repeated misconduct follows a documented escalation pathway.",
      "Humiliation, degrading punishment and retaliatory treatment are not acceptable.",
      "Student leadership roles operate with defined authority, review and handover.",
      "Attendance and punctuality concerns are addressed early with learner and family support.",
      "This control is reviewed by the relevant school leader and escalated when material risk emerges."
    ],
    "rolesResponsibilities": [
      "School Guardian: owns implementation of this policy, monitors compliance and initiates review when conditions change.",
      "School/Section leadership: owns culture consistency and serious escalation.",
      "Teachers and staff: model expectations, respond proportionately and document material incidents.",
      "Student leaders: serve within defined authority and are accountable for conduct and handover.",
      "Learners: understand expectations, repair harm where appropriate and participate in constructive voice channels."
    ],
    "rules": [
      "Do not insult, mock, intimidate, shout over others, spread rumours or refuse responsibility merely because you disagree.",
      "Actions under student voice, recognition & participation must follow this approved policy and the governing KHP-OS process rather than informal custom.",
      "Material incidents are recorded before they are treated as closed.",
      "Consequences must relate to behaviour, safety, restoration or accountability rather than personal anger.",
      "Student leaders may not exercise disciplinary powers reserved for staff.",
      "Repeated attendance or punctuality patterns require intervention rather than endless isolated warnings."
    ],
    "exceptions": [
      "Immediate safety risks may require temporary removal or restriction before restorative steps occur."
    ],
    "escalation": [
      "Normal concerns: Guide/Tutor → Sectional Promoter → School Guardian → formal review.",
      "For safety, abuse, violence, bullying or serious dignity concerns, seek a trusted adult or School Guardian immediately.",
      "Safeguarding concerns leave the ordinary behaviour pathway immediately.",
      "Serious/repeated incidents escalate to the designated school leader with parent communication where appropriate."
    ],
    "recordsEvidence": [
      "Records directly demonstrating compliance with student voice, recognition & participation.",
      "Culture expectations and induction records.",
      "Incident, restorative action and escalation records.",
      "Recognition records.",
      "Student voice/council records and reviews.",
      "Attendance and punctuality intervention evidence."
    ],
    "source": "KNS approved policy CUL-P03, revision 2; master snapshot 3 December 2026. Adapt local terms before school approval."
  },
  "EVT-P01": {
    "purpose": "To establish the school-wide rules and responsibilities for events & special programmes so that the school can ensure every school event or special programme is purposeful, safe, financially controlled and operationally ready.",
    "scope": "This policy applies to school events, external participants, trips, competitions, showcases, vendors, venues, consent, payments and programme close-out. It governs every school activity materially connected to events & special programmes.",
    "principles": [
      "No event proceeds without a clear purpose, accountable owner and approval.",
      "Safeguarding and safety are designed before promotion and execution.",
      "Budget and commercial commitments are approved before money is committed.",
      "Participant information, consent and payments are traceable.",
      "Every event closes with reconciliation, evidence and learning."
    ],
    "policyStatements": [
      "The school will manage events & special programmes through a documented, accountable and evidence-based control.",
      "Each material event has an approved charter defining purpose, owner, date, audience, budget and success criteria.",
      "Risk, safeguarding, venue, transport and emergency arrangements are proportionate to the activity.",
      "External participants, vendors and volunteers operate under the school's safeguarding and access expectations.",
      "Event income and expenditure follow normal financial governance.",
      "Post-event close-out records attendance, incidents, finances, outcomes and lessons.",
      "This control is reviewed by the relevant school leader and escalated when material risk emerges."
    ],
    "rolesResponsibilities": [
      "School Guardian: owns implementation of this policy, monitors compliance and initiates review when conditions change.",
      "Event owner: accountable for planning, delivery, evidence and close-out.",
      "School Guardian: approves operational readiness and unresolved material risks.",
      "Finance/Admin: controls budget, collections, payments and reconciliation.",
      "Safeguarding/operations owners: review risks within their authority."
    ],
    "rules": [
      "Actions under events & special programmes must follow this approved policy and the governing KHP-OS process rather than informal custom.",
      "Public promotion must not begin before the event has an accountable owner and approval path.",
      "Required consent, participant data and payment status must be known before participation.",
      "Vendors may not receive informal commitments outside procurement/financial authority.",
      "Material event changes require documented re-approval of affected risks or costs."
    ],
    "exceptions": [
      "Urgent school-community responses may use abbreviated planning only where minimum safety, authority and finance controls remain intact."
    ],
    "escalation": [
      "Unresolved safety, safeguarding, funding, venue or staffing risks escalate before the event proceeds.",
      "Serious incidents move into the relevant safeguarding, safety or financial investigation pathway."
    ],
    "recordsEvidence": [
      "Records directly demonstrating compliance with events & special programmes.",
      "Event charter and approvals.",
      "Risk assessment, safeguarding and emergency plan.",
      "Registration, consent and payment records.",
      "Vendor, venue and logistics evidence.",
      "Attendance, incident, financial reconciliation and close-out records."
    ],
    "source": "KNS approved policy EVT-P01, revision 1; master snapshot 3 December 2026. Adapt local terms before school approval."
  },
  "EVT-P02": {
    "purpose": "To establish the school-wide rules and responsibilities for event safety, participation & external participant so that the school can ensure every school event or special programme is purposeful, safe, financially controlled and operationally ready.",
    "scope": "This policy applies to school events, external participants, trips, competitions, showcases, vendors, venues, consent, payments and programme close-out. It governs every school activity materially connected to event safety, participation & external participant.",
    "principles": [
      "No event proceeds without a clear purpose, accountable owner and approval.",
      "Safeguarding and safety are designed before promotion and execution.",
      "Budget and commercial commitments are approved before money is committed.",
      "Participant information, consent and payments are traceable.",
      "Every event closes with reconciliation, evidence and learning."
    ],
    "policyStatements": [
      "The school will manage event safety, participation & external participant through a documented, accountable and evidence-based control.",
      "Each material event has an approved charter defining purpose, owner, date, audience, budget and success criteria.",
      "Risk, safeguarding, venue, transport and emergency arrangements are proportionate to the activity.",
      "External participants, vendors and volunteers operate under the school's safeguarding and access expectations.",
      "Event income and expenditure follow normal financial governance.",
      "Post-event close-out records attendance, incidents, finances, outcomes and lessons.",
      "This is a critical control: material exceptions require School Custodian oversight."
    ],
    "rolesResponsibilities": [
      "School Guardian: owns implementation of this policy, monitors compliance and initiates review when conditions change.",
      "Event owner: accountable for planning, delivery, evidence and close-out.",
      "School Guardian: approves operational readiness and unresolved material risks.",
      "Finance/Admin: controls budget, collections, payments and reconciliation.",
      "Safeguarding/operations owners: review risks within their authority."
    ],
    "rules": [
      "Actions under event safety, participation & external participant must follow this approved policy and the governing KHP-OS process rather than informal custom.",
      "Public promotion must not begin before the event has an accountable owner and approval path.",
      "Required consent, participant data and payment status must be known before participation.",
      "Vendors may not receive informal commitments outside procurement/financial authority.",
      "Material event changes require documented re-approval of affected risks or costs."
    ],
    "exceptions": [
      "Urgent school-community responses may use abbreviated planning only where minimum safety, authority and finance controls remain intact."
    ],
    "escalation": [
      "Unresolved safety, safeguarding, funding, venue or staffing risks escalate before the event proceeds.",
      "Serious incidents move into the relevant safeguarding, safety or financial investigation pathway."
    ],
    "recordsEvidence": [
      "Records directly demonstrating compliance with event safety, participation & external participant.",
      "Event charter and approvals.",
      "Risk assessment, safeguarding and emergency plan.",
      "Registration, consent and payment records.",
      "Vendor, venue and logistics evidence.",
      "Attendance, incident, financial reconciliation and close-out records."
    ],
    "source": "KNS approved policy EVT-P02, revision 1; master snapshot 3 December 2026. Adapt local terms before school approval."
  },
  "FIN-P01": {
    "purpose": "To establish the school-wide rules and responsibilities for financial governance & authority so that the school can protect school funds, revenue, affordability, financial records and decision integrity.",
    "scope": "This policy applies to fees, cash, transfers, expenses, procurement, vendors, concessions, scholarships, sponsorships, donations and financial reporting. It governs every school activity materially connected to financial governance & authority.",
    "principles": [
      "Human dignity → learning integrity → system sustainability → responsible growth.",
      "Money serves the mission; it does not define it.",
      "Every financial transaction must be authorised, recorded and reconcilable.",
      "No person should control request, approval, payment and reconciliation for the same material transaction.",
      "School funds are used only for approved institutional purposes.",
      "Families receive clear, consistent and documented financial communication.",
      "Financial exceptions require explicit authority and an evidence trail."
    ],
    "policyStatements": [
      "Finance/Admin records each accounting period; the School Custodian reviews, returns or approves official financial figures.",
      "Protect staff dignity, training, planning capacity, learning materials and safety.",
      "Funding or payment does not buy authority over pedagogy, discipline or culture.",
      "The school will manage financial governance & authority through a documented, accountable and evidence-based control.",
      "The school maintains defined financial authority limits and approval responsibilities.",
      "Revenue and receivables are recorded against identifiable obligations and payers.",
      "Procurement decisions consider need, value, suitability, conflicts of interest and available budget.",
      "Discounts, scholarships and concessions follow approved criteria rather than informal promises.",
      "Cash and account balances are reconciled at defined intervals and discrepancies are investigated promptly.",
      "This is a critical control: material exceptions require School Custodian oversight."
    ],
    "rolesResponsibilities": [
      "School Guardian: owns implementation of this policy, monitors compliance and initiates review when conditions change.",
      "School Custodian: approves reserved financial matters and material exceptions.",
      "School Guardian: ensures financial controls operate and approved budgets are respected.",
      "Finance/Admin owner: records transactions, maintains receivables and performs reconciliations.",
      "Requesting/receiving staff: confirm need and receipt but do not self-approve material expenditure."
    ],
    "rules": [
      "Approved financial records are controlled; exceptions follow documented authority.",
      "Do not lower standards, exploit staff or sell shortcuts to earn revenue.",
      "Actions under financial governance & authority must follow this approved policy and the governing KHP-OS process rather than informal custom.",
      "No undocumented cash collection, payment, discount, refund or write-off is permitted.",
      "A payment must not be represented as received until evidence is available.",
      "Vendor selection and expense approval must be free from undisclosed conflicts of interest.",
      "Receipts, invoices, approvals and reconciliation evidence must be retained.",
      "Outstanding balances and exceptions must be visible to the authorised school leadership."
    ],
    "exceptions": [
      "Urgent safety or continuity expenditure may use emergency authority where delay would materially harm learners or operations; normal evidence and retrospective review still apply."
    ],
    "escalation": [
      "Suspected fraud, diversion, unexplained shortage or unauthorised commitment is escalated immediately to the School Custodian.",
      "Material reconciliation differences remain open until resolved or formally accepted by an authorised reviewer."
    ],
    "recordsEvidence": [
      "Records directly demonstrating compliance with financial governance & authority.",
      "Fee schedules and approved concessions.",
      "Invoices, receipts, payment evidence and ledgers.",
      "Procurement requests, approvals and vendor evidence.",
      "Bank/cash reconciliations and variance records.",
      "Financial approvals and exception records."
    ],
    "source": "KNS approved policy FIN-P01, revision 2; master snapshot 3 December 2026. Adapt local terms before school approval."
  },
  "FIN-P02": {
    "purpose": "Manage school fees transparently, sustainably and with respect for learners and families.\n\nTo establish the school-wide rules and responsibilities for school fees, payment & receivables so that the school can protect school funds, revenue, affordability, financial records and decision integrity.",
    "scope": "This policy applies to fees, cash, transfers, expenses, procurement, vendors, concessions, scholarships, sponsorships, donations and financial reporting. It governs every school activity materially connected to school fees, payment & receivables.",
    "principles": [
      "Every financial transaction must be authorised, recorded and reconcilable.",
      "No person should control request, approval, payment and reconciliation for the same material transaction.",
      "School funds are used only for approved institutional purposes.",
      "Families receive clear, consistent and documented financial communication.",
      "Financial exceptions require explicit authority and an evidence trail."
    ],
    "policyStatements": [
      "Use the school's latest approved fee schedule, instalment terms, payment deadlines and concessions.",
      "Families receive clear billing, receipts and outstanding balance information.",
      "Financial matters are administrative matters; a learner's dignity is protected regardless of family finances.",
      "The school will manage school fees, payment & receivables through a documented, accountable and evidence-based control.",
      "The school maintains defined financial authority limits and approval responsibilities.",
      "Revenue and receivables are recorded against identifiable obligations and payers.",
      "Procurement decisions consider need, value, suitability, conflicts of interest and available budget.",
      "Discounts, scholarships and concessions follow approved criteria rather than informal promises.",
      "Cash and account balances are reconciled at defined intervals and discrepancies are investigated promptly.",
      "This is a critical control: material exceptions require School Custodian oversight."
    ],
    "rolesResponsibilities": [
      "School Guardian: owns implementation of this policy, monitors compliance and initiates review when conditions change.",
      "School Custodian: approves reserved financial matters and material exceptions.",
      "School Guardian: ensures financial controls operate and approved budgets are respected.",
      "Finance/Admin owner: records transactions, maintains receivables and performs reconciliations.",
      "Requesting/receiving staff: confirm need and receipt but do not self-approve material expenditure."
    ],
    "rules": [
      "Do not use historical KNS amounts, penalties or assessment-access rules as automatic partner-school defaults.",
      "Only the authorised finance channel handles billing, concessions and payment exceptions; classroom teachers and learners are not collection agents.",
      "Any restrictions or consequences must be independently reviewed for current legal, safeguarding and educational obligations before adoption.",
      "Actions under school fees, payment & receivables must follow this approved policy and the governing KHP-OS process rather than informal custom.",
      "No undocumented cash collection, payment, discount, refund or write-off is permitted.",
      "A payment must not be represented as received until evidence is available.",
      "Vendor selection and expense approval must be free from undisclosed conflicts of interest.",
      "Receipts, invoices, approvals and reconciliation evidence must be retained.",
      "Outstanding balances and exceptions must be visible to the authorised school leadership."
    ],
    "exceptions": [
      "Urgent safety or continuity expenditure may use emergency authority where delay would materially harm learners or operations; normal evidence and retrospective review still apply."
    ],
    "escalation": [
      "Suspected fraud, diversion, unexplained shortage or unauthorised commitment is escalated immediately to the School Custodian.",
      "Material reconciliation differences remain open until resolved or formally accepted by an authorised reviewer."
    ],
    "recordsEvidence": [
      "Records directly demonstrating compliance with school fees, payment & receivables.",
      "Fee schedules and approved concessions.",
      "Invoices, receipts, payment evidence and ledgers.",
      "Procurement requests, approvals and vendor evidence.",
      "Bank/cash reconciliations and variance records.",
      "Financial approvals and exception records."
    ],
    "source": "KNS approved policy FIN-P02, revision 2; master snapshot 3 December 2026. Adapt local terms before school approval."
  },
  "FIN-P03": {
    "purpose": "To establish the school-wide rules and responsibilities for scholarships, discounts & concessions so that the school can protect school funds, revenue, affordability, financial records and decision integrity.",
    "scope": "This policy applies to fees, cash, transfers, expenses, procurement, vendors, concessions, scholarships, sponsorships, donations and financial reporting. It governs every school activity materially connected to scholarships, discounts & concessions.",
    "principles": [
      "Every financial transaction must be authorised, recorded and reconcilable.",
      "No person should control request, approval, payment and reconciliation for the same material transaction.",
      "School funds are used only for approved institutional purposes.",
      "Families receive clear, consistent and documented financial communication.",
      "Financial exceptions require explicit authority and an evidence trail."
    ],
    "policyStatements": [
      "The school will manage scholarships, discounts & concessions through a documented, accountable and evidence-based control.",
      "The school maintains defined financial authority limits and approval responsibilities.",
      "Revenue and receivables are recorded against identifiable obligations and payers.",
      "Procurement decisions consider need, value, suitability, conflicts of interest and available budget.",
      "Discounts, scholarships and concessions follow approved criteria rather than informal promises.",
      "Cash and account balances are reconciled at defined intervals and discrepancies are investigated promptly.",
      "This control is reviewed by the relevant school leader and escalated when material risk emerges."
    ],
    "rolesResponsibilities": [
      "School Guardian: owns implementation of this policy, monitors compliance and initiates review when conditions change.",
      "School Custodian: approves reserved financial matters and material exceptions.",
      "School Guardian: ensures financial controls operate and approved budgets are respected.",
      "Finance/Admin owner: records transactions, maintains receivables and performs reconciliations.",
      "Requesting/receiving staff: confirm need and receipt but do not self-approve material expenditure."
    ],
    "rules": [
      "Actions under scholarships, discounts & concessions must follow this approved policy and the governing KHP-OS process rather than informal custom.",
      "No undocumented cash collection, payment, discount, refund or write-off is permitted.",
      "A payment must not be represented as received until evidence is available.",
      "Vendor selection and expense approval must be free from undisclosed conflicts of interest.",
      "Receipts, invoices, approvals and reconciliation evidence must be retained.",
      "Outstanding balances and exceptions must be visible to the authorised school leadership."
    ],
    "exceptions": [
      "Urgent safety or continuity expenditure may use emergency authority where delay would materially harm learners or operations; normal evidence and retrospective review still apply."
    ],
    "escalation": [
      "Suspected fraud, diversion, unexplained shortage or unauthorised commitment is escalated immediately to the School Custodian.",
      "Material reconciliation differences remain open until resolved or formally accepted by an authorised reviewer."
    ],
    "recordsEvidence": [
      "Records directly demonstrating compliance with scholarships, discounts & concessions.",
      "Fee schedules and approved concessions.",
      "Invoices, receipts, payment evidence and ledgers.",
      "Procurement requests, approvals and vendor evidence.",
      "Bank/cash reconciliations and variance records.",
      "Financial approvals and exception records."
    ],
    "source": "KNS approved policy FIN-P03, revision 1; master snapshot 3 December 2026. Adapt local terms before school approval."
  },
  "FIN-P04": {
    "purpose": "To establish the school-wide rules and responsibilities for procurement, expenses & vendor so that the school can protect school funds, revenue, affordability, financial records and decision integrity.",
    "scope": "This policy applies to fees, cash, transfers, expenses, procurement, vendors, concessions, scholarships, sponsorships, donations and financial reporting. It governs every school activity materially connected to procurement, expenses & vendor.",
    "principles": [
      "Every financial transaction must be authorised, recorded and reconcilable.",
      "No person should control request, approval, payment and reconciliation for the same material transaction.",
      "School funds are used only for approved institutional purposes.",
      "Families receive clear, consistent and documented financial communication.",
      "Financial exceptions require explicit authority and an evidence trail."
    ],
    "policyStatements": [
      "The school will manage procurement, expenses & vendor through a documented, accountable and evidence-based control.",
      "The school maintains defined financial authority limits and approval responsibilities.",
      "Revenue and receivables are recorded against identifiable obligations and payers.",
      "Procurement decisions consider need, value, suitability, conflicts of interest and available budget.",
      "Discounts, scholarships and concessions follow approved criteria rather than informal promises.",
      "Cash and account balances are reconciled at defined intervals and discrepancies are investigated promptly.",
      "This is a critical control: material exceptions require School Custodian oversight."
    ],
    "rolesResponsibilities": [
      "School Guardian: owns implementation of this policy, monitors compliance and initiates review when conditions change.",
      "School Custodian: approves reserved financial matters and material exceptions.",
      "School Guardian: ensures financial controls operate and approved budgets are respected.",
      "Finance/Admin owner: records transactions, maintains receivables and performs reconciliations.",
      "Requesting/receiving staff: confirm need and receipt but do not self-approve material expenditure."
    ],
    "rules": [
      "Actions under procurement, expenses & vendor must follow this approved policy and the governing KHP-OS process rather than informal custom.",
      "No undocumented cash collection, payment, discount, refund or write-off is permitted.",
      "A payment must not be represented as received until evidence is available.",
      "Vendor selection and expense approval must be free from undisclosed conflicts of interest.",
      "Receipts, invoices, approvals and reconciliation evidence must be retained.",
      "Outstanding balances and exceptions must be visible to the authorised school leadership."
    ],
    "exceptions": [
      "Urgent safety or continuity expenditure may use emergency authority where delay would materially harm learners or operations; normal evidence and retrospective review still apply."
    ],
    "escalation": [
      "Suspected fraud, diversion, unexplained shortage or unauthorised commitment is escalated immediately to the School Custodian.",
      "Material reconciliation differences remain open until resolved or formally accepted by an authorised reviewer."
    ],
    "recordsEvidence": [
      "Records directly demonstrating compliance with procurement, expenses & vendor.",
      "Fee schedules and approved concessions.",
      "Invoices, receipts, payment evidence and ledgers.",
      "Procurement requests, approvals and vendor evidence.",
      "Bank/cash reconciliations and variance records.",
      "Financial approvals and exception records."
    ],
    "source": "KNS approved policy FIN-P04, revision 1; master snapshot 3 December 2026. Adapt local terms before school approval."
  },
  "FIN-P05": {
    "purpose": "To establish the school-wide rules and responsibilities for cash, reconciliation & financial records so that the school can protect school funds, revenue, affordability, financial records and decision integrity.",
    "scope": "This policy applies to fees, cash, transfers, expenses, procurement, vendors, concessions, scholarships, sponsorships, donations and financial reporting. It governs every school activity materially connected to cash, reconciliation & financial records.",
    "principles": [
      "Every financial transaction must be authorised, recorded and reconcilable.",
      "No person should control request, approval, payment and reconciliation for the same material transaction.",
      "School funds are used only for approved institutional purposes.",
      "Families receive clear, consistent and documented financial communication.",
      "Financial exceptions require explicit authority and an evidence trail."
    ],
    "policyStatements": [
      "The school will manage cash, reconciliation & financial records through a documented, accountable and evidence-based control.",
      "The school maintains defined financial authority limits and approval responsibilities.",
      "Revenue and receivables are recorded against identifiable obligations and payers.",
      "Procurement decisions consider need, value, suitability, conflicts of interest and available budget.",
      "Discounts, scholarships and concessions follow approved criteria rather than informal promises.",
      "Cash and account balances are reconciled at defined intervals and discrepancies are investigated promptly.",
      "This is a critical control: material exceptions require School Custodian oversight."
    ],
    "rolesResponsibilities": [
      "School Guardian: owns implementation of this policy, monitors compliance and initiates review when conditions change.",
      "School Custodian: approves reserved financial matters and material exceptions.",
      "School Guardian: ensures financial controls operate and approved budgets are respected.",
      "Finance/Admin owner: records transactions, maintains receivables and performs reconciliations.",
      "Requesting/receiving staff: confirm need and receipt but do not self-approve material expenditure."
    ],
    "rules": [
      "Actions under cash, reconciliation & financial records must follow this approved policy and the governing KHP-OS process rather than informal custom.",
      "No undocumented cash collection, payment, discount, refund or write-off is permitted.",
      "A payment must not be represented as received until evidence is available.",
      "Vendor selection and expense approval must be free from undisclosed conflicts of interest.",
      "Receipts, invoices, approvals and reconciliation evidence must be retained.",
      "Outstanding balances and exceptions must be visible to the authorised school leadership."
    ],
    "exceptions": [
      "Urgent safety or continuity expenditure may use emergency authority where delay would materially harm learners or operations; normal evidence and retrospective review still apply."
    ],
    "escalation": [
      "Suspected fraud, diversion, unexplained shortage or unauthorised commitment is escalated immediately to the School Custodian.",
      "Material reconciliation differences remain open until resolved or formally accepted by an authorised reviewer."
    ],
    "recordsEvidence": [
      "Records directly demonstrating compliance with cash, reconciliation & financial records.",
      "Fee schedules and approved concessions.",
      "Invoices, receipts, payment evidence and ledgers.",
      "Procurement requests, approvals and vendor evidence.",
      "Bank/cash reconciliations and variance records.",
      "Financial approvals and exception records."
    ],
    "source": "KNS approved policy FIN-P05, revision 1; master snapshot 3 December 2026. Adapt local terms before school approval."
  },
  "FIN-P06": {
    "purpose": "To establish the school-wide rules and responsibilities for revenue, sponsorship & donations so that the school can protect school funds, revenue, affordability, financial records and decision integrity.",
    "scope": "This policy applies to fees, cash, transfers, expenses, procurement, vendors, concessions, scholarships, sponsorships, donations and financial reporting. It governs every school activity materially connected to revenue, sponsorship & donations.",
    "principles": [
      "Every financial transaction must be authorised, recorded and reconcilable.",
      "No person should control request, approval, payment and reconciliation for the same material transaction.",
      "School funds are used only for approved institutional purposes.",
      "Families receive clear, consistent and documented financial communication.",
      "Financial exceptions require explicit authority and an evidence trail."
    ],
    "policyStatements": [
      "The school will manage revenue, sponsorship & donations through a documented, accountable and evidence-based control.",
      "The school maintains defined financial authority limits and approval responsibilities.",
      "Revenue and receivables are recorded against identifiable obligations and payers.",
      "Procurement decisions consider need, value, suitability, conflicts of interest and available budget.",
      "Discounts, scholarships and concessions follow approved criteria rather than informal promises.",
      "Cash and account balances are reconciled at defined intervals and discrepancies are investigated promptly.",
      "This control is reviewed by the relevant school leader and escalated when material risk emerges."
    ],
    "rolesResponsibilities": [
      "School Guardian: owns implementation of this policy, monitors compliance and initiates review when conditions change.",
      "School Custodian: approves reserved financial matters and material exceptions.",
      "School Guardian: ensures financial controls operate and approved budgets are respected.",
      "Finance/Admin owner: records transactions, maintains receivables and performs reconciliations.",
      "Requesting/receiving staff: confirm need and receipt but do not self-approve material expenditure."
    ],
    "rules": [
      "Actions under revenue, sponsorship & donations must follow this approved policy and the governing KHP-OS process rather than informal custom.",
      "No undocumented cash collection, payment, discount, refund or write-off is permitted.",
      "A payment must not be represented as received until evidence is available.",
      "Vendor selection and expense approval must be free from undisclosed conflicts of interest.",
      "Receipts, invoices, approvals and reconciliation evidence must be retained.",
      "Outstanding balances and exceptions must be visible to the authorised school leadership."
    ],
    "exceptions": [
      "Urgent safety or continuity expenditure may use emergency authority where delay would materially harm learners or operations; normal evidence and retrospective review still apply."
    ],
    "escalation": [
      "Suspected fraud, diversion, unexplained shortage or unauthorised commitment is escalated immediately to the School Custodian.",
      "Material reconciliation differences remain open until resolved or formally accepted by an authorised reviewer."
    ],
    "recordsEvidence": [
      "Records directly demonstrating compliance with revenue, sponsorship & donations.",
      "Fee schedules and approved concessions.",
      "Invoices, receipts, payment evidence and ledgers.",
      "Procurement requests, approvals and vendor evidence.",
      "Bank/cash reconciliations and variance records.",
      "Financial approvals and exception records."
    ],
    "source": "KNS approved policy FIN-P06, revision 1; master snapshot 3 December 2026. Adapt local terms before school approval."
  },
  "GOV-P01": {
    "purpose": "Define how authority, delegation and escalation work so routine execution does not depend on the Vision Custodian.",
    "scope": "All KNS staff, leaders, campuses, operating systems and delegated institutional decisions.",
    "principles": [
      "Authority follows role and documented delegation, not personality.",
      "Decisions should be made at the lowest competent level.",
      "Escalation increases visibility but does not automatically remove ownership.",
      "Reserved strategic authority remains with the Vision Custodian."
    ],
    "policyStatements": [
      "Authority is stewardship, not ownership; roles are functions rather than personal identities.",
      "Routine decisions occur at the lowest competent level using defined Decide, Approve, Consult and Inform rights.",
      "Leadership attends to exceptions, risk, deteriorating trends, overdue actions and strategic decisions rather than micromanagement.",
      "Escalation does not remove ownership.",
      "Every recurring responsibility must have a named role owner.",
      "Decision rights must be explicit enough that staff know what they may decide, what needs approval and what must be escalated.",
      "The School Guardian owns whole-school execution within delegated authority.",
      "Routine operational matters should not be escalated to the Vision Custodian when an authorised role can resolve them."
    ],
    "rolesResponsibilities": [
      "Vision Custodian: protects purpose, strategy and reserved institutional authority.",
      "School Guardian: owns whole-school execution and delegated operational decisions.",
      "Inspectors and Sectional Promoters: decide and escalate within their functional scope.",
      "All staff: act within role authority and escalate material exceptions through the defined route."
    ],
    "rules": [
      "No person may approve a matter explicitly reserved for a higher authority.",
      "Delegation must identify scope, duration and limits where those are material.",
      "Critical safeguarding, safety, legal or institutional-risk routes override ordinary reporting convenience.",
      "A recurring matter that repeatedly reaches the Vision Custodian unnecessarily must be treated as a system-design defect."
    ],
    "exceptions": [
      "Emergency action may be taken to protect people or prevent material harm where waiting for ordinary approval would increase risk; the action must be documented and reviewed promptly."
    ],
    "escalation": [
      "Escalate when a matter exceeds role authority, crosses material risk thresholds, remains unresolved beyond its SLA, or requires reserved institutional authority.",
      "Repeated unnecessary escalation triggers review of role clarity, capability or process design."
    ],
    "recordsEvidence": [
      "Role Charters and authority matrix.",
      "Delegation and handover records.",
      "Escalation records.",
      "Decision and action records."
    ],
    "source": "KNS approved policy GOV-P01, revision 2; master snapshot 3 December 2026. Adapt local terms before school approval."
  },
  "GOV-P02": {
    "purpose": "Maintain a single governed source of current policies, procedures and institutional knowledge.\n\nControl how KNS policies, processes, playbooks and institutional documents are created, approved, versioned, communicated and retired.",
    "scope": "All controlled KNS institutional documents and all roles that create, approve, use or maintain them.",
    "principles": [
      "KHP-OS is the authoritative source for controlled operating documents.",
      "Approved versions are immutable; changes create new versions.",
      "A document is not institutional policy merely because somebody wrote or shared it.",
      "Staff should see the current version relevant to their role."
    ],
    "policyStatements": [
      "Documentation hierarchy: Constitution/Principles → Policies → Playbooks → Protocols/SOPs → Tools.",
      "Every controlled document has an ID, owner, version, effective date, approver, review date, related processes and change history.",
      "Review learner guidance lightly each term, deeply annually, and after serious incidents, repeated ambiguity or approved changes.",
      "Old handbooks, retired slogans, former schedules and unapproved inherited rules are not active authority.",
      "Every controlled policy and process must have a code, owner, status and version history.",
      "Only an approved active version is authoritative.",
      "Superseded versions remain historically traceable.",
      "Material policy changes require communication and, where designated, fresh acknowledgement or training."
    ],
    "rolesResponsibilities": [
      "Vision Custodian: approves foundational strategic policy where reserved.",
      "School Guardian: stewards the institutional control library and approves within delegated authority.",
      "Functional owners: draft and maintain documents within their domains.",
      "Staff: follow active versions and complete required acknowledgements."
    ],
    "rules": [
      "Propose changes in writing with evidence, obtain designated review, communicate approved versions, train staff and retire superseded versions.",
      "No silent edits or automatic adoption of a KAEC starter template.",
      "Do not overwrite an approved policy or process version.",
      "Do not use exported copies as the master when KHP-OS contains a later active version.",
      "Draft or registered items must be visibly distinguished from adopted documents.",
      "Review dates must trigger review, not automatic renewal or expiry unless policy states otherwise."
    ],
    "exceptions": [
      "An emergency temporary instruction may operate before formal documentation where immediate institutional protection requires it; it must be recorded, time-bounded and regularised promptly."
    ],
    "escalation": [
      "Conflicting active documents or unclear authority are escalated to the School Guardian.",
      "Foundational policy conflicts are escalated to the Vision Custodian."
    ],
    "recordsEvidence": [
      "Policy Register.",
      "Process Register.",
      "Version history.",
      "Approval records.",
      "Acknowledgements and training records.",
      "Document change log."
    ],
    "source": "KNS approved policy GOV-P02, revision 3; master snapshot 3 December 2026. Adapt local terms before school approval."
  },
  "GOV-P03": {
    "purpose": "To establish the school-wide rules and responsibilities for records, data & confidentiality so that the school can protect institutional authority, continuity, accountability and lawful decision-making.",
    "scope": "This policy applies to governors, custodians, school leaders, staff, contractors, partners, records and institutional commitments. It governs every school activity materially connected to records, data & confidentiality.",
    "principles": [
      "Authority must be explicit, traceable and exercised within delegated limits.",
      "Important decisions must leave an evidence trail.",
      "Sensitive information is accessed only by people with a legitimate operational need.",
      "The school maintains continuity even when individual leaders are absent.",
      "Legal, regulatory, contractual and safeguarding duties override convenience."
    ],
    "policyStatements": [
      "Educational results, diagnosis, observations and safeguarding information are restricted to authorised people.",
      "Important decisions and evidence belong to the institution rather than individual memory.",
      "Current approved sources take precedence over clearly marked archives.",
      "The school will manage records, data & confidentiality through a documented, accountable and evidence-based control.",
      "Institutional authority is exercised through approved roles, delegations and documented decisions.",
      "Controlled documents must have a clear owner, version, effective date and review path.",
      "Records must be accurate, retrievable, access-controlled and retained for an appropriate period.",
      "External commitments must be approved by the role holding the relevant authority.",
      "Material changes must be communicated to affected people and implemented with evidence.",
      "This is a critical control: material exceptions require School Custodian oversight."
    ],
    "rolesResponsibilities": [
      "School Guardian: owns implementation of this policy, monitors compliance and initiates review when conditions change.",
      "School Custodian: protects institutional authority, approves critical controls and resolves reserved matters.",
      "School Guardian: owns day-to-day institutional implementation and ensures controls are followed.",
      "Control owner: maintains the document, monitors compliance and initiates review when conditions change.",
      "All staff: operate within delegated authority and preserve required records."
    ],
    "rules": [
      "Actions under records, data & confidentiality must follow this approved policy and the governing KHP-OS process rather than informal custom.",
      "No person may approve a matter outside their documented authority.",
      "Controlled records may not be deleted, altered or back-dated to conceal a decision or event.",
      "Material exceptions require a named approver, reason, duration and follow-up action.",
      "Critical institutional decisions must identify the decision owner, evidence considered and implementation owner."
    ],
    "exceptions": [
      "Emergency action may precede normal approval only where delay would create material harm; the action must be documented and retrospectively reviewed."
    ],
    "escalation": [
      "Escalate suspected legal, safeguarding, financial, data or authority breaches immediately to the School Guardian and School Custodian.",
      "Unresolved governance disputes move to the highest uninvolved authorised role."
    ],
    "recordsEvidence": [
      "Records directly demonstrating compliance with records, data & confidentiality.",
      "Approved policies, processes and delegations.",
      "Decision and approval records.",
      "Controlled document history and acknowledgements.",
      "Regulatory, contractual or compliance evidence where applicable."
    ],
    "source": "KNS approved policy GOV-P03, revision 2; master snapshot 3 December 2026. Adapt local terms before school approval."
  },
  "GOV-P04": {
    "purpose": "To establish the school-wide rules and responsibilities for regulatory compliance so that the school can protect institutional authority, continuity, accountability and lawful decision-making.",
    "scope": "This policy applies to governors, custodians, school leaders, staff, contractors, partners, records and institutional commitments. It governs every school activity materially connected to regulatory compliance.",
    "principles": [
      "Authority must be explicit, traceable and exercised within delegated limits.",
      "Important decisions must leave an evidence trail.",
      "Sensitive information is accessed only by people with a legitimate operational need.",
      "The school maintains continuity even when individual leaders are absent.",
      "Legal, regulatory, contractual and safeguarding duties override convenience."
    ],
    "policyStatements": [
      "The school will manage regulatory compliance through a documented, accountable and evidence-based control.",
      "Institutional authority is exercised through approved roles, delegations and documented decisions.",
      "Controlled documents must have a clear owner, version, effective date and review path.",
      "Records must be accurate, retrievable, access-controlled and retained for an appropriate period.",
      "External commitments must be approved by the role holding the relevant authority.",
      "Material changes must be communicated to affected people and implemented with evidence.",
      "This is a critical control: material exceptions require School Custodian oversight."
    ],
    "rolesResponsibilities": [
      "School Guardian: owns implementation of this policy, monitors compliance and initiates review when conditions change.",
      "School Custodian: protects institutional authority, approves critical controls and resolves reserved matters.",
      "School Guardian: owns day-to-day institutional implementation and ensures controls are followed.",
      "Control owner: maintains the document, monitors compliance and initiates review when conditions change.",
      "All staff: operate within delegated authority and preserve required records."
    ],
    "rules": [
      "Actions under regulatory compliance must follow this approved policy and the governing KHP-OS process rather than informal custom.",
      "No person may approve a matter outside their documented authority.",
      "Controlled records may not be deleted, altered or back-dated to conceal a decision or event.",
      "Material exceptions require a named approver, reason, duration and follow-up action.",
      "Critical institutional decisions must identify the decision owner, evidence considered and implementation owner."
    ],
    "exceptions": [
      "Emergency action may precede normal approval only where delay would create material harm; the action must be documented and retrospectively reviewed."
    ],
    "escalation": [
      "Escalate suspected legal, safeguarding, financial, data or authority breaches immediately to the School Guardian and School Custodian.",
      "Unresolved governance disputes move to the highest uninvolved authorised role."
    ],
    "recordsEvidence": [
      "Records directly demonstrating compliance with regulatory compliance.",
      "Approved policies, processes and delegations.",
      "Decision and approval records.",
      "Controlled document history and acknowledgements.",
      "Regulatory, contractual or compliance evidence where applicable."
    ],
    "source": "KNS approved policy GOV-P04, revision 1; master snapshot 3 December 2026. Adapt local terms before school approval."
  },
  "GOV-P05": {
    "purpose": "To establish the school-wide rules and responsibilities for contracts & external commitments so that the school can protect institutional authority, continuity, accountability and lawful decision-making.",
    "scope": "This policy applies to governors, custodians, school leaders, staff, contractors, partners, records and institutional commitments. It governs every school activity materially connected to contracts & external commitments.",
    "principles": [
      "Authority must be explicit, traceable and exercised within delegated limits.",
      "Important decisions must leave an evidence trail.",
      "Sensitive information is accessed only by people with a legitimate operational need.",
      "The school maintains continuity even when individual leaders are absent.",
      "Legal, regulatory, contractual and safeguarding duties override convenience."
    ],
    "policyStatements": [
      "The school will manage contracts & external commitments through a documented, accountable and evidence-based control.",
      "Institutional authority is exercised through approved roles, delegations and documented decisions.",
      "Controlled documents must have a clear owner, version, effective date and review path.",
      "Records must be accurate, retrievable, access-controlled and retained for an appropriate period.",
      "External commitments must be approved by the role holding the relevant authority.",
      "Material changes must be communicated to affected people and implemented with evidence.",
      "This control is reviewed by the relevant school leader and escalated when material risk emerges."
    ],
    "rolesResponsibilities": [
      "School Guardian: owns implementation of this policy, monitors compliance and initiates review when conditions change.",
      "School Custodian: protects institutional authority, approves critical controls and resolves reserved matters.",
      "School Guardian: owns day-to-day institutional implementation and ensures controls are followed.",
      "Control owner: maintains the document, monitors compliance and initiates review when conditions change.",
      "All staff: operate within delegated authority and preserve required records."
    ],
    "rules": [
      "Actions under contracts & external commitments must follow this approved policy and the governing KHP-OS process rather than informal custom.",
      "No person may approve a matter outside their documented authority.",
      "Controlled records may not be deleted, altered or back-dated to conceal a decision or event.",
      "Material exceptions require a named approver, reason, duration and follow-up action.",
      "Critical institutional decisions must identify the decision owner, evidence considered and implementation owner."
    ],
    "exceptions": [
      "Emergency action may precede normal approval only where delay would create material harm; the action must be documented and retrospectively reviewed."
    ],
    "escalation": [
      "Escalate suspected legal, safeguarding, financial, data or authority breaches immediately to the School Guardian and School Custodian.",
      "Unresolved governance disputes move to the highest uninvolved authorised role."
    ],
    "recordsEvidence": [
      "Records directly demonstrating compliance with contracts & external commitments.",
      "Approved policies, processes and delegations.",
      "Decision and approval records.",
      "Controlled document history and acknowledgements.",
      "Regulatory, contractual or compliance evidence where applicable."
    ],
    "source": "KNS approved policy GOV-P05, revision 1; master snapshot 3 December 2026. Adapt local terms before school approval."
  },
  "GOV-P06": {
    "purpose": "To establish the school-wide rules and responsibilities for partnership & external relationship so that the school can protect institutional authority, continuity, accountability and lawful decision-making.",
    "scope": "This policy applies to governors, custodians, school leaders, staff, contractors, partners, records and institutional commitments. It governs every school activity materially connected to partnership & external relationship.",
    "principles": [
      "Authority must be explicit, traceable and exercised within delegated limits.",
      "Important decisions must leave an evidence trail.",
      "Sensitive information is accessed only by people with a legitimate operational need.",
      "The school maintains continuity even when individual leaders are absent.",
      "Legal, regulatory, contractual and safeguarding duties override convenience."
    ],
    "policyStatements": [
      "The school will manage partnership & external relationship through a documented, accountable and evidence-based control.",
      "Institutional authority is exercised through approved roles, delegations and documented decisions.",
      "Controlled documents must have a clear owner, version, effective date and review path.",
      "Records must be accurate, retrievable, access-controlled and retained for an appropriate period.",
      "External commitments must be approved by the role holding the relevant authority.",
      "Material changes must be communicated to affected people and implemented with evidence.",
      "This enabling control is reviewed on the school's normal institutional review cycle."
    ],
    "rolesResponsibilities": [
      "School Guardian: owns implementation of this policy, monitors compliance and initiates review when conditions change.",
      "School Custodian: protects institutional authority, approves critical controls and resolves reserved matters.",
      "School Guardian: owns day-to-day institutional implementation and ensures controls are followed.",
      "Control owner: maintains the document, monitors compliance and initiates review when conditions change.",
      "All staff: operate within delegated authority and preserve required records."
    ],
    "rules": [
      "Actions under partnership & external relationship must follow this approved policy and the governing KHP-OS process rather than informal custom.",
      "No person may approve a matter outside their documented authority.",
      "Controlled records may not be deleted, altered or back-dated to conceal a decision or event.",
      "Material exceptions require a named approver, reason, duration and follow-up action.",
      "Critical institutional decisions must identify the decision owner, evidence considered and implementation owner."
    ],
    "exceptions": [
      "Emergency action may precede normal approval only where delay would create material harm; the action must be documented and retrospectively reviewed."
    ],
    "escalation": [
      "Escalate suspected legal, safeguarding, financial, data or authority breaches immediately to the School Guardian and School Custodian.",
      "Unresolved governance disputes move to the highest uninvolved authorised role."
    ],
    "recordsEvidence": [
      "Records directly demonstrating compliance with partnership & external relationship.",
      "Approved policies, processes and delegations.",
      "Decision and approval records.",
      "Controlled document history and acknowledgements.",
      "Regulatory, contractual or compliance evidence where applicable."
    ],
    "source": "KNS approved policy GOV-P06, revision 1; master snapshot 3 December 2026. Adapt local terms before school approval."
  },
  "GOV-P07": {
    "purpose": "To establish the school-wide rules and responsibilities for business continuity so that the school can protect institutional authority, continuity, accountability and lawful decision-making.",
    "scope": "This policy applies to governors, custodians, school leaders, staff, contractors, partners, records and institutional commitments. It governs every school activity materially connected to business continuity.",
    "principles": [
      "Authority must be explicit, traceable and exercised within delegated limits.",
      "Important decisions must leave an evidence trail.",
      "Sensitive information is accessed only by people with a legitimate operational need.",
      "The school maintains continuity even when individual leaders are absent.",
      "Legal, regulatory, contractual and safeguarding duties override convenience."
    ],
    "policyStatements": [
      "The school will manage business continuity through a documented, accountable and evidence-based control.",
      "Institutional authority is exercised through approved roles, delegations and documented decisions.",
      "Controlled documents must have a clear owner, version, effective date and review path.",
      "Records must be accurate, retrievable, access-controlled and retained for an appropriate period.",
      "External commitments must be approved by the role holding the relevant authority.",
      "Material changes must be communicated to affected people and implemented with evidence.",
      "This is a critical control: material exceptions require School Custodian oversight."
    ],
    "rolesResponsibilities": [
      "School Guardian: owns implementation of this policy, monitors compliance and initiates review when conditions change.",
      "School Custodian: protects institutional authority, approves critical controls and resolves reserved matters.",
      "School Guardian: owns day-to-day institutional implementation and ensures controls are followed.",
      "Control owner: maintains the document, monitors compliance and initiates review when conditions change.",
      "All staff: operate within delegated authority and preserve required records."
    ],
    "rules": [
      "Actions under business continuity must follow this approved policy and the governing KHP-OS process rather than informal custom.",
      "No person may approve a matter outside their documented authority.",
      "Controlled records may not be deleted, altered or back-dated to conceal a decision or event.",
      "Material exceptions require a named approver, reason, duration and follow-up action.",
      "Critical institutional decisions must identify the decision owner, evidence considered and implementation owner."
    ],
    "exceptions": [
      "Emergency action may precede normal approval only where delay would create material harm; the action must be documented and retrospectively reviewed."
    ],
    "escalation": [
      "Escalate suspected legal, safeguarding, financial, data or authority breaches immediately to the School Guardian and School Custodian.",
      "Unresolved governance disputes move to the highest uninvolved authorised role."
    ],
    "recordsEvidence": [
      "Records directly demonstrating compliance with business continuity.",
      "Approved policies, processes and delegations.",
      "Decision and approval records.",
      "Controlled document history and acknowledgements.",
      "Regulatory, contractual or compliance evidence where applicable."
    ],
    "source": "KNS approved policy GOV-P07, revision 1; master snapshot 3 December 2026. Adapt local terms before school approval."
  },
  "GOV-P08": {
    "purpose": "To establish the school-wide rules and responsibilities for institutional change management so that the school can protect institutional authority, continuity, accountability and lawful decision-making.",
    "scope": "This policy applies to governors, custodians, school leaders, staff, contractors, partners, records and institutional commitments. It governs every school activity materially connected to institutional change management.",
    "principles": [
      "Authority must be explicit, traceable and exercised within delegated limits.",
      "Important decisions must leave an evidence trail.",
      "Sensitive information is accessed only by people with a legitimate operational need.",
      "The school maintains continuity even when individual leaders are absent.",
      "Legal, regulatory, contractual and safeguarding duties override convenience."
    ],
    "policyStatements": [
      "Change is proposed in writing, justified with evidence, reviewed by designated system stewards, communicated and explicitly trained.",
      "Do not alter foundational dignity, responsibility transfer, productive struggle or reflection casually.",
      "Design recurring processes to operate without personal founder supervision.",
      "The school will manage institutional change management through a documented, accountable and evidence-based control.",
      "Institutional authority is exercised through approved roles, delegations and documented decisions.",
      "Controlled documents must have a clear owner, version, effective date and review path.",
      "Records must be accurate, retrievable, access-controlled and retained for an appropriate period.",
      "External commitments must be approved by the role holding the relevant authority.",
      "Material changes must be communicated to affected people and implemented with evidence.",
      "This enabling control is reviewed on the school's normal institutional review cycle."
    ],
    "rolesResponsibilities": [
      "School Guardian: owns implementation of this policy, monitors compliance and initiates review when conditions change.",
      "School Custodian: protects institutional authority, approves critical controls and resolves reserved matters.",
      "School Guardian: owns day-to-day institutional implementation and ensures controls are followed.",
      "Control owner: maintains the document, monitors compliance and initiates review when conditions change.",
      "All staff: operate within delegated authority and preserve required records."
    ],
    "rules": [
      "Actions under institutional change management must follow this approved policy and the governing KHP-OS process rather than informal custom.",
      "No person may approve a matter outside their documented authority.",
      "Controlled records may not be deleted, altered or back-dated to conceal a decision or event.",
      "Material exceptions require a named approver, reason, duration and follow-up action.",
      "Critical institutional decisions must identify the decision owner, evidence considered and implementation owner."
    ],
    "exceptions": [
      "Emergency action may precede normal approval only where delay would create material harm; the action must be documented and retrospectively reviewed."
    ],
    "escalation": [
      "Escalate suspected legal, safeguarding, financial, data or authority breaches immediately to the School Guardian and School Custodian.",
      "Unresolved governance disputes move to the highest uninvolved authorised role."
    ],
    "recordsEvidence": [
      "Records directly demonstrating compliance with institutional change management.",
      "Approved policies, processes and delegations.",
      "Decision and approval records.",
      "Controlled document history and acknowledgements.",
      "Regulatory, contractual or compliance evidence where applicable."
    ],
    "source": "KNS approved policy GOV-P08, revision 2; master snapshot 3 December 2026. Adapt local terms before school approval."
  },
  "HPD-P01": {
    "purpose": "Reveal, train and deploy human potential through discovery, capability, action and contribution.\n\nGovern how KNS helps learners discover, develop and deploy potential through evidence, practice, reflection and contribution.",
    "scope": "Learner discovery, skills, leadership, financial capability, Young CEO activity, projects, reflection, portfolio and transition.",
    "principles": [
      "Potential is progressively discovered and demonstrated; KNS does not permanently label a child.",
      "Development requires exposure, practice, feedback, application and reflection.",
      "Academic achievement is important but is not the whole definition of human potential.",
      "Learners should increasingly create value and contribute, not merely consume instruction."
    ],
    "policyStatements": [
      "Builder traits: Mission-Driven, Solution-Focused, Action-Oriented, Value-Creating and Humanity-Serving.",
      "Discover identity, strengths, curiosity and values; develop thinking, leadership, money intelligence, craftsmanship and problem-solving; deploy capability to create value.",
      "Use evidence of exploration, emerging capability, development and demonstrated mastery instead of permanently labelling potential.",
      "KNS provides structured opportunities for learners to explore interests, capabilities and meaningful problems.",
      "Potential hypotheses must remain open to new evidence.",
      "Skills and project progression should produce observable competence and portfolio evidence.",
      "PipuPath supports learner-facing reflection and portfolio activity while KHP-OS governs institutional execution."
    ],
    "rolesResponsibilities": [
      "School Guardian: owns whole-school Human Potential outcomes.",
      "Academic Inspector and Sectional Promoters: integrate projects and learner development with academic life.",
      "Skill Inspector: owns skills and Young CEO execution.",
      "Teachers/facilitators: provide evidence, coaching and opportunities without fixed labels.",
      "Learners: increasingly own choices, practice, reflection and contribution."
    ],
    "rules": [
      "Do not reduce Human Potential Development to talent shows or personality labels.",
      "Do not claim competence without evidence.",
      "Do not confuse participation with mastery.",
      "Learner-facing digital activity must follow safeguarding and privacy controls."
    ],
    "exceptions": [
      "A learner may change pathway when evidence and developmental need support the change; changes should be intentional rather than impulsive or punitive."
    ],
    "escalation": [
      "Escalate persistent programme failure, serious learner welfare concerns, unsafe activity, or resource constraints preventing required development."
    ],
    "recordsEvidence": [
      "Discovery evidence.",
      "Skills progression.",
      "Project and leadership evidence.",
      "Reflections.",
      "Human Potential Record and portfolio."
    ],
    "source": "KNS approved policy HPD-P01, revision 2; master snapshot 3 December 2026. Adapt local terms before school approval."
  },
  "HPD-P02": {
    "purpose": "Develop practical competence, craftsmanship, confidence and visible skill mastery.\n\nEnsure every KNS learner can enter a practical skills pathway by informed choice, develop progressively through demonstrated competence, change pathway without stigma where justified, and receive safe, evidence-based skills delivery.",
    "scope": "All KNS school-owned practical skills pathways, term offerings, learner pathway selection/change, skills delivery, competency evidence, recovery and weekly programme review. Private PipuPath profiles, missions and reflections remain outside this policy unless the learner deliberately shares an evidence reference with the school.",
    "principles": [
      "A skills pathway is a development choice, not a permanent label of what a learner can or cannot become.",
      "Learner choice matters: discovery evidence can inform selection but must not lock a learner into a pathway.",
      "One primary KNS skills pathway per learner per term keeps ownership clear; approved changes preserve history rather than rewriting it.",
      "Attendance is exposure, not competence. Progression requires specific practical evidence and human verification.",
      "The KNS competency ladder is Exposure → Foundation → Independent → Applied → Value Creation.",
      "Competency levels are verified progressively; the system does not skip levels or auto-promote from attendance, popularity or time served.",
      "The person who records competency evidence cannot verify that same evidence.",
      "Unsafe practical conditions stop delivery. Safety/resource failures and missed sessions become visible operational exceptions, not hidden explanations.",
      "Verified school-owned skills evidence may feed O16 Potential Development as evidence, but it does not automatically change a potential hypothesis.",
      "PipuPath remains learner-facing/private; O17 stores only school-owned operational records and deliberately shared evidence references."
    ],
    "policyStatements": [
      "Set a skill goal, practise repeatedly, receive feedback, correct technique, build projects, document progress and present evidence.",
      "Aim to demonstrate mastery of at least one practical skill during the Builder journey.",
      "KNS maintains a configurable skills catalogue and term/campus offerings rather than hard-coding permanent programmes into the product.",
      "An offering cannot activate until it has a named Skills Facilitator, safety readiness and usable resources.",
      "Pathway selection records the learner, offering, basis and reason; capacity is checked before confirmation.",
      "A learner may request or be supported to request a pathway change when interest, fit, opportunity, safety, accessibility or development evidence warrants review.",
      "Skill Inspector or School Guardian decides pathway changes; an approved future-dated change executes only on/after its effective date.",
      "Each practical competency evidence item names the competency area, level, observation, evidence reference and observer.",
      "Skill Inspector or School Guardian independently verifies competency evidence; verified levels cannot skip the five-level sequence.",
      "Verification creates a linked school-owned O16 skills-application evidence record so staff do not re-enter the same proof in two modules.",
      "Skills sessions record planned focus and outcome. Delivered sessions require safe conditions and evidence; missed sessions require a recovery date and an O4 Issue.",
      "Safety concern creates at least a P1 O4 Issue; blocked resources create at least P2; ordinary missed delivery creates an O4 issue and recovery obligation.",
      "Weekly skills review compares planned/delivered/missed sessions, verified competency evidence, safety/resource exceptions, recovery and value-creation progress.",
      "A weekly review with missed sessions cannot submit without a recovery action note, and material delivery exceptions must already be linked to O4.",
      "The weekly review preparer cannot approve their own review."
    ],
    "rolesResponsibilities": [
      "School Guardian: owns whole-school skills governance, approves major exceptions, can manage offerings/selection/change and independently verify where appropriate.",
      "Skill Inspector: primary owner of pathway selection/change, offering readiness, programme quality, competency verification and weekly review approval.",
      "Skills Facilitator: plans/delivers assigned sessions, records evidence, identifies exceptions, supports learner change requests and prepares weekly reviews; cannot verify own competency evidence or self-approve weekly review.",
      "Sectional Promoter/Teacher: may contribute discovery/context through O16 and learner support routes, but do not independently confirm a skill pathway unless holding the designated skills authority.",
      "Learner: participates in pathway choice/change conversations and demonstrates practical competence; learner voice is evidence, not a permanent label.",
      "O4 issue owner: resolves the safety/resource/missed-delivery exception through the universal Issue Engine.",
      "O16: receives verified school-owned skills evidence as potential-development evidence without importing private PipuPath data."
    ],
    "rules": [
      "Attendance alone does not prove mastery; learners must produce, perform, solve or create.",
      "Academy options and schedules follow the latest approved school notice.",
      "Never assign or retain a learner in a pathway solely because an adult has labelled them talented or untalented.",
      "Never treat attendance, age, term length or session count as proof of competence.",
      "Never activate a practical offering with blocked safety readiness, blocked resources or no assigned Skills Facilitator.",
      "Never exceed recorded offering capacity without a separately governed capacity/placement decision.",
      "Never silently move a learner between pathways; use the change request/decision/execution trail.",
      "Never skip competency ladder levels during verification.",
      "Never allow the evidence recorder to verify the same competency evidence.",
      "Never mark a practical session delivered when a safety concern or blocked resource prevented safe delivery.",
      "Never hide a missed session or material delivery exception outside O4.",
      "Never copy private PipuPath profile, mission or reflection content into O17 as routine operating data."
    ],
    "exceptions": [
      "A learner may remain Not Assessed on the competency ladder while participating; no forced progress label is required.",
      "A pathway change may be approved because of development fit, learner choice, accessibility, capacity, safety or programme availability; change is not a punishment.",
      "Resource readiness may be Partial where safe delivery remains genuinely possible; Blocked resources prevent normal activation/delivery.",
      "A cancelled session caused by an approved whole-school calendar change does not automatically imply staff failure, but programme impact still appears in weekly review.",
      "Where a learner requires reasonable support or safeguarding consideration, the appropriate learner-support/safeguarding process governs that need; O17 records only the skills-operational consequence."
    ],
    "escalation": [
      "Facilitator delivery/safety/resource issue → Skill Inspector.",
      "Institutional resource/capacity constraint → School Guardian.",
      "P1 safety issue → O4 automatic escalation and safeguarding/operations route where relevant.",
      "Repeated missed skills delivery or unresolved recovery → Skill Inspector then School Guardian through O4.",
      "Pathway change exception or unresolved learner-placement dispute → School Guardian.",
      "Safeguarding concern discovered during skills activity → safeguarding route immediately; do not investigate inside O17."
    ],
    "recordsEvidence": [
      "Skills pathway catalogue and status.",
      "Term/campus offering, facilitator, capacity and readiness evidence.",
      "Learner selection and pathway-change decision history.",
      "Session plan/delivery evidence, safety/resource state, recovery date and linked O4 issue.",
      "Competency evidence, verifier, verification note and linked O16 evidence ID.",
      "Weekly review counts, exception/recovery notes, approval/return record.",
      "O17 event/audit trail."
    ],
    "source": "KNS approved policy HPD-P02, revision 2; master snapshot 3 December 2026. Adapt local terms before school approval."
  },
  "HPD-P03": {
    "purpose": "Make Builder capability visible through real projects, portfolio evidence and defence.\n\nMake problem solving, project ownership, reflection, defence and portfolio evidence a repeatable KNS learner-development system rather than an occasional exhibition exercise.",
    "scope": "KNS Builder Projects, individual Personal Projects/capstones, Builder Defence, showcase readiness and learner-shared portfolio references. Event logistics for Builder Summit remain in Events & Special Programmes; private PipuPath project/reflection content remains in PipuPath unless deliberately shared.",
    "principles": [
      "Projects begin with a meaningful problem, not with a decoration, product or presentation idea.",
      "Builder Projects develop collaboration and shared problem solving; Personal Projects develop end-to-end individual ownership.",
      "For KNS normal design, JSS1–SS2 learners primarily participate in collaborative Builder Projects while SS3 completes an individual Personal Project/capstone; approved developmental exceptions may be made without turning the rule into punishment.",
      "PipuPath remains the learner-facing project/reflection/portfolio environment; KHP-OS governs institutional execution, deadlines, ownership, evidence, exceptions and defence.",
      "Team success never becomes automatic Human Potential evidence for every member. Individual contribution must be observed and independently verified.",
      "A project is not complete because slides look attractive. Investigation, reasoning, a real build, testing and reflection must be evidenced.",
      "Builder Defence is an evidence-based learning defence, not a popularity contest, beauty pageant, public vote or one-number project score.",
      "Showcase readiness is different from project completion: a project can be educationally complete without being selected/ready for a public showcase.",
      "Learner portfolios remain learner-owned. KHP-OS records only a deliberately shared project/portfolio reference and the institutional reason for using it.",
      "Failure, revision and weak first attempts are legitimate project evidence when learners investigate, test, reflect and improve responsibly."
    ],
    "policyStatements": [
      "Five certification components: Mission Declaration; real Builder Project; Skill Mastery; Leadership Evidence; Builder Defence.",
      "Builder Season: mission selection → project design → project execution → portfolio creation → Builder Defence.",
      "Projects can be businesses, products, digital solutions, community improvements or social-impact initiatives that create value for real people.",
      "Each active-term Project Cycle has a campus, accountable owner, dates and a seven-milestone calendar: Problem, Investigation, Solution Design, Build, Test, Reflection and Defence Preparation.",
      "Every project is either builder_team or personal, has a mentor, meaningful problem statement and governed learner membership.",
      "A builder_team project requires at least two active learners and a lead before work begins; a personal project requires exactly one learner owner.",
      "Project membership is set early and normally freezes after defence readiness so evidence/ownership cannot be rewritten at the end.",
      "Milestones progress only through evidence. A submitter cannot verify their own milestone evidence.",
      "Missed milestone deadlines become Human Potential Development recovery issues rather than disappearing; recovery remains required until valid evidence is independently verified.",
      "Project stages are gated by verified milestones: Problem+Investigation before Solution Design; Solution Design before Build; Build before Test; Test before Reflection; all seven before Defence Ready.",
      "Builder Defence is scheduled only after all milestones are independently verified. Panel outcome is narrative: completed, showcase_ready or revision_required; no popularity or compulsory numeric ranking.",
      "Revision-required defence returns the project to reflection and creates a recovery issue with a due date.",
      "Project close-out requires a completed defence outcome; project completion itself creates no automatic individual evidence.",
      "Individual contribution evidence is separately recorded for project members and independently verified before linking into O16 as project evidence.",
      "A learner-shared PipuPath/project portfolio reference may be recorded only after deliberate sharing is confirmed and only after the project is defended/completed; independent verification links it into O16 as learner_shared_portfolio evidence.",
      "Private PipuPath journals, project text, profile data, mission history and reflections are never pulled into KHP-OS through the existing aggregate-only PipuPath bridge.",
      "Builder Summit/showcase event registration, audience, venue, payments, vendors, safety and run-of-show remain in Events & Special Programmes, not O20.",
      "If a project uses real money, off-site work, public/external participants or higher-risk activity, the relevant Finance, Safeguarding, Parent Consent and/or Events controls apply in addition to HPD-P03."
    ],
    "rolesResponsibilities": [
      "School Guardian: owns whole-school compliance, approves material exceptions and oversees defence/showcase readiness.",
      "Academic Inspector: primary institutional owner of Builder Project quality, milestone verification standards and Builder Defence.",
      "Sectional Promoters: coordinate sections, verify evidence independently where appropriate, detect missed milestones and support mentors.",
      "Teachers: mentor Builder Project teams, guide investigation/build/test/reflection, submit evidence and record individual contribution without inflating credit.",
      "Skill Inspector/Skills Facilitators: may mentor cross-disciplinary/personal projects where their expertise is relevant; they do not bypass Academic/Defence governance.",
      "Learners: own the problem-solving work, evidence, reflection and contribution appropriate to their project role; project membership does not guarantee evidence credit.",
      "Vision Custodian: receives aggregate programme health/strategic exceptions and does not routinely inspect learner-level project evidence merely by executive status.",
      "PipuPath: learner-facing project/reflection/portfolio product; KHP-OS receives only school-owned records and deliberately shared references, not private learner content."
    ],
    "rules": [
      "Document problem, solution, process, results and lessons; demonstrate real execution and explain what comes next.",
      "Do not create projects solely for exhibition, marks, social media or decoration without a meaningful problem/inquiry.",
      "Do not let a team begin as an active Builder Project without a clear member set and lead, or a Personal Project without one owner.",
      "Do not advance project stages merely because a week ended; use verified milestone evidence.",
      "Do not let the evidence submitter verify the same milestone, individual contribution or learner-shared portfolio reference.",
      "Do not award every team member the same Human Potential evidence automatically.",
      "Do not make project revenue, aesthetics, expensive materials, public applause, votes or presentation charisma the primary definition of project quality.",
      "Do not make SS3 Personal Project a substitute for WAEC/NECO preparation; capstone and external-exam preparation remain separate responsibilities.",
      "Do not copy private PipuPath content into KHP-OS by default or treat PipuPath aggregate signals as individual evidence.",
      "Do not expose project work to unsafe/off-site/public activity without the applicable safeguards/consents.",
      "Do not turn O20 into event management, finance accounting or a duplicate learner social/project platform."
    ],
    "exceptions": [
      "A learner may move out of a project before defence readiness with a documented reason; their previously verified individual evidence remains historically attributable.",
      "A project may be withdrawn for safety, feasibility, resource or developmental reasons by coordinating authority; withdrawal is not automatic academic/behaviour failure.",
      "A project may complete after a defence outcome of completed even when it is not showcase_ready.",
      "A revision-required defence may be re-presented after corrective work; the earlier defence record remains in history.",
      "Where learner-specific need makes group participation inappropriate, School Guardian/Academic Inspector may approve a Personal Project or modified participation without stigmatising the learner."
    ],
    "escalation": [
      "Missed project milestone → O4 Human Potential Development issue → mentor/Sectional Promoter → Academic Inspector if overdue/repeated.",
      "Unsafe, abusive, off-site or consent concern → Safeguarding/Parent controls immediately.",
      "Real-money project activity → Finance/Young CEO/approved transaction controls as applicable.",
      "Public showcase/event execution → Events & Special Programmes.",
      "Persistent inability to execute Builder Projects across a section/term → Academic Inspector → School Guardian → Institutional Performance review.",
      "Project evidence/dispute or defence revision → Sectional Promoter/Academic Inspector; strategic exception only rises to School Guardian/Vision Custodian where threshold is met."
    ],
    "recordsEvidence": [
      "Project cycle and milestone calendar",
      "Project type, problem statement, beneficiary, mentor and membership history",
      "Seven milestone evidence/verification records and missed-milestone recovery issue references",
      "Individual contribution evidence and linked O16 project evidence IDs",
      "Builder Defence schedule, panel reference, narrative feedback, learner response, outcome and evidence",
      "Revision issue/reference where applicable",
      "Project close-out evidence",
      "Deliberately shared portfolio/project references and linked O16 learner_shared_portfolio evidence IDs",
      "PipuPath reference only where deliberately shared; no private PipuPath content",
      "Audit events and term close-out evidence"
    ],
    "source": "KNS approved policy HPD-P03, revision 2; master snapshot 3 December 2026. Adapt local terms before school approval."
  },
  "HPD-P04": {
    "purpose": "Develop financial intelligence, entrepreneurship, leadership and responsible value creation.\n\nDevelop learners who can create responsible value: identify a real problem, understand a user/customer, build a useful response, understand cost and price, communicate value, test responsibly, manage money records and improve from evidence.",
    "scope": "KNS Young CEO Hub cycles, sessions, learner ventures, value/sales tests and individual value-creation evidence for enrolled KNS learners. External Young CEO Challenge participants/events use the Events & Special Programmes architecture and are not silently enrolled into the internal school Hub.",
    "principles": [
      "Young CEO means value creator, not child cash-chaser: solving a meaningful problem and learning how value works comes before profit.",
      "Simulation is a valid learning route; no learner is required to sell for real money to prove entrepreneurship or value-creation capability.",
      "A successful team result is not automatic evidence for every member; individual contribution must be observed and verified separately.",
      "Profit, revenue, popularity or pitch charisma cannot become a single Young CEO ranking or automatic potential label.",
      "The venture journey is Problem → Customer/User → Solution → Value Proposition → Costing → Pricing → Communication/Pitch → Selling/Value Test → Money Management → Iteration.",
      "Real-money activity must remain age-appropriate, approved, safeguarded and referenced to Finance/Admin records; KHP-OS is not a cash ledger or marketplace.",
      "Learners must not be placed into debt, speculative investment, gambling-like activity, unsafe work, deceptive selling or age-restricted/illegal goods/services in the name of entrepreneurship.",
      "PipuPath may guide missions/reflection/portfolio privately; KHP-OS stores school-owned execution and deliberately shared evidence references only.",
      "Failure of an idea, test or sale is learning evidence when reflected upon responsibly; it is not automatic learner failure."
    ],
    "policyStatements": [
      "Understand value, money decisions, trade-offs, earning, saving and responsible spending.",
      "Identify a need, design a solution or offer, test with real people, learn from results and improve.",
      "Contribute to community problems through practical service or solutions.",
      "Every Young CEO Hub cycle has a term, campus, accountable owner, dates and delivery record.",
      "Required Hub sessions are planned and evidenced; missed required sessions create an O4 Human Potential Development recovery issue rather than disappearing.",
      "A venture may be individual or team-based. Each learner may have only one active venture in the same Hub cycle so responsibility is clear.",
      "Every venture begins with a real problem statement and receives ten required milestones: Problem, Customer/User, Solution, Value Proposition, Costing, Pricing, Communication/Pitch, Selling/Value Test, Money Management and Iteration.",
      "Milestone evidence is submitted by a facilitator/owner and independently verified by School Guardian or Skill Inspector; the submitter cannot verify their own milestone evidence.",
      "Venture stages cannot advance simply because time passed: core milestones gate Building, financial/communication milestones gate Selling, and all ten milestones must be independently verified before venture completion.",
      "Simulation is the default sales mode. Internal-school real-money selling requires an appropriate Finance/Admin record reference before the selling stage. External selling additionally requires the applicable school/safeguarding/parent-consent approval reference.",
      "KHP-OS records only approval/Finance references for real transactions; payment collection, refunds, custody and accounting remain in Finance/Admin/approved transaction systems.",
      "Individual value-creation evidence requires an active venture member, specific contribution note, evidence reference and observed time. Only independently verified evidence links into O16 as value_creation evidence.",
      "Venture completion does not auto-create evidence for team members. A learner receives only the individual evidence actually demonstrated and verified.",
      "Private PipuPath journals, profile inference or private network content must not be copied into KHP-OS as institutional evidence without deliberate learner-sharing and an appropriate school purpose.",
      "Young CEO Hub does not replace HPD-006 Financial Capability: O18 develops foundational financial judgement; O19 applies value creation in a venture context.",
      "Young CEO Hub does not replace Builder Project/Personal Project: O19 focuses value creation; HPD-P03 later governs formal Builder Projects, Defence, Showcase and Portfolio."
    ],
    "rolesResponsibilities": [
      "Skill Inspector: primary Young CEO Hub operating owner; plans cycles, maintains standards, verifies milestone/member evidence where independent, and escalates commercial/safety exceptions.",
      "School Guardian: approves/oversees material Young CEO commercial exposure, may verify independently, and owns whole-school compliance and exceptions.",
      "Teachers/Skills Facilitators/Sectional Promoters: may facilitate assigned cycles/ventures/sessions, coach teams, submit milestone evidence and record individual contribution evidence within governed learner visibility.",
      "Learner: chooses/participates in a venture, contributes to problem/customer/solution/value work, reflects on results and is accountable for their own contribution; learner is not personally liable for school-controlled commercial obligations.",
      "Finance/Admin: owns real-money transaction/custody/accounting records and provides the reference used by O19.",
      "Safeguarding/Parent Experience owners: provide applicable approval/consent/safety controls for external or higher-exposure activities.",
      "Vision Custodian: sees aggregate strategic health/risks and does not routinely receive learner-level O19 evidence merely by being executive."
    ],
    "rules": [
      "Do not describe a learner as an entrepreneur/CEO merely because they attended Hub sessions.",
      "Do not rank Young CEO learners primarily by money made, revenue, profit, likes, votes or popularity.",
      "Do not require a learner to invest personal money, borrow, enter debt or guarantee school-controlled venture obligations.",
      "Do not permit gambling, betting, speculative schemes, deceptive claims, unsafe work, age-restricted products/services, unlawful trade or exploitation.",
      "Do not begin external real-money selling without the applicable institutional/safeguarding/parent-consent approval reference.",
      "Do not enter real-money selling stage without the Finance/Admin transaction-record reference.",
      "Do not record team success as individual evidence for inactive/non-contributing members.",
      "Do not let the person who submitted milestone/member evidence verify that same evidence.",
      "Do not waive any of the ten core venture milestones merely to make a venture appear complete.",
      "Do not copy private PipuPath reflection/profile/network data into the institutional record by default.",
      "Do not use O19 as a payment processor, sales ledger, inventory ledger or substitute for Finance/Admin controls."
    ],
    "exceptions": [
      "A simulation-only venture may complete all value-creation learning without real sales.",
      "An idea or venture may be withdrawn with a recorded reason; withdrawal is not adverse academic/behaviour evidence by itself.",
      "A missed Hub session may be recovered with evidence; School Guardian/Skill Inspector may waive a recovery obligation only with a documented operational reason, while the original miss remains in history.",
      "External Young CEO Challenge or public-facing competition participants may include non-KNS learners only through the appropriate Events/Special Programmes registration, safeguarding, consent and commercial controls rather than internal learner anchors.",
      "Where safeguarding/security requires immediate stopping of a venture or sales activity, safety controls override normal venture progression and the operational record is reconciled afterward."
    ],
    "escalation": [
      "Missed required Hub delivery → O4 issue to session owner, then Skill Inspector/School Guardian if overdue.",
      "Unsafe, exploitative, coercive or inappropriate learner/customer interaction → Safeguarding route immediately.",
      "Real-money discrepancy/refund/cash-custody concern → Finance Governance route; O19 retains only the reference.",
      "External selling/marketing exposure without required approvals → School Guardian and Safeguarding/Parent Experience owners before continuation.",
      "Repeated inability to complete milestones → facilitator/Skill Inspector coaching and review, not fabricated verification.",
      "Material Young CEO programme failure across a term → School Guardian then Institutional Performance review.",
      "External Young CEO Challenge/event exception → Events & Special Programmes system."
    ],
    "recordsEvidence": [
      "Young CEO Hub cycle and session records",
      "Session delivery evidence and O4 recovery issue/reference where missed",
      "Venture canvas: problem, user/customer, solution and value proposition",
      "Sales mode and applicable approval/Finance references",
      "Ten venture milestone evidence/verification records",
      "Venture membership history",
      "Individual value-creation contribution evidence and independent verification",
      "Linked O16 value_creation evidence ID for verified individual contribution",
      "Venture completion/withdrawal record",
      "Programme audit events and close-out evidence"
    ],
    "source": "KNS approved policy HPD-P04, revision 2; master snapshot 3 December 2026. Adapt local terms before school approval."
  },
  "HPD-P05": {
    "purpose": "Ensure every final-year KNS learner leaves with a verified picture of their readiness for life after secondary school, a meaningful next-step pathway, evidence of what they can do, and owned actions for any remaining gaps.",
    "scope": "Active SS3 learners preparing to transition from KNS. WorldReady covers Human Potential transition readiness, personal capstone/portfolio evidence and next-step planning. WAEC/NECO preparation, examination administration, formal admission into tertiary institutions, employment contracts and external opportunity execution remain governed elsewhere.",
    "principles": [
      "WorldReady is a developmental transition profile, not a single score, ranking, pass mark or substitute for WAEC/NECO.",
      "The final-year learner remains responsible for their choices and evidence; KNS guides, verifies and prepares rather than deciding the learner's life for them.",
      "A learner may be strong in some readiness domains and still have genuine gaps in others; the record must preserve that nuance instead of averaging it away.",
      "Ready means all ten WorldReady domains are demonstrated with independently verified evidence, the SS3 Personal Project/capstone is completed, and a verified learner-shared portfolio reference exists.",
      "Ready With Actions is a valid developmental outcome when unresolved domains have named, dated transition actions; it is not a hidden failure label.",
      "Not Ready identifies material unresolved readiness gaps at the review point; it is not a permanent identity judgment about the learner.",
      "WorldReady uses evidence already generated through Human Potential, leadership, financial capability, skills, projects, academic work and deliberately shared portfolio artefacts; it should not create a second parallel learner-development system.",
      "Private PipuPath content remains private unless the learner deliberately shares a reference for institutional use.",
      "Transition planning may include higher education, entrepreneurship, employment, apprenticeship/vocational development, service/gap-year pathways or an honestly undecided pathway.",
      "A learner's pathway may change. The purpose is to build informed next-step agency, not lock the learner into an early choice."
    ],
    "policyStatements": [
      "Every active SS3 learner should have one active WorldReady record in the relevant final-year term/cycle.",
      "The WorldReady profile uses ten domains: Self Understanding, Independent Learning, Problem Solving & Building, Communication, Collaboration, Leadership & Service, Financial Capability, Digital Responsibility, Portfolio & Capstone, and Transition Planning.",
      "Each domain is reviewed as Not Evidenced, Emerging or Demonstrated and requires a written evidence summary.",
      "A domain cannot be marked Demonstrated without independently verified WorldReady evidence.",
      "Evidence may reference approved O16 Potential Progress Reviews, active O16 potential evidence, completed learner projects, verified learner-shared portfolio links or other controlled evidence appropriate to the domain.",
      "The evidence submitter cannot verify their own WorldReady evidence.",
      "The WorldReady owner records the learner's current next-step pathway, pathway summary and relevant reference(s).",
      "A final Ready outcome requires all ten domains Demonstrated, a completed personal SS3 project/capstone, a verified learner-shared portfolio reference, and no unresolved transition actions.",
      "A Ready With Actions outcome requires at least one unresolved domain and an owned transition action for every unresolved domain.",
      "Transition actions have an owner, due date, expected change, completion evidence and independent verification.",
      "Not Ready requires at least one domain that remains Emerging or Not Evidenced and a reasoned review summary.",
      "WorldReady readiness outcomes do not automatically change examination eligibility, graduation status, admission status, fees, employment eligibility or other external decisions.",
      "Closed WorldReady records preserve the evidence and decision trail; they are not deleted when a learner graduates or leaves KNS."
    ],
    "rolesResponsibilities": [
      "School Guardian: owns whole-school WorldReady completion and unresolved transition risk.",
      "Academic Inspector: co-owns independent-learning, academic-transition and capstone readiness and may verify evidence/reviews.",
      "Skill Inspector: co-owns skills, value-creation, financial capability and practical transition readiness and may verify evidence/reviews.",
      "Sectional Promoter: coordinates SS3 completion, gathers evidence and tracks transition actions but does not unilaterally declare final readiness.",
      "Teachers/Skills Facilitators: contribute specific evidence, mentor transition actions and help learners prepare artefacts without inflating readiness.",
      "Learner: owns their pathway choices, Personal Project, portfolio sharing and transition preparation; institutional evidence should reflect what the learner has actually demonstrated.",
      "Vision Custodian: sees aggregate readiness and strategic transition gaps; routine learner-level evidence remains with the operating roles unless intervention is required.",
      "PipuPath: remains the learner-facing environment for reflection/portfolio where applicable; only deliberately shared references enter KHP-OS."
    ],
    "rules": [
      "Do not reduce WorldReady to one percentage, grade, badge or league table.",
      "Do not mark a domain Demonstrated without verified evidence.",
      "Do not let the evidence submitter verify the same evidence.",
      "Do not mark a learner Ready because they passed WAEC/NECO or because they are academically strong.",
      "Do not mark a learner Ready without the completed SS3 Personal Project/capstone and verified learner-shared portfolio reference.",
      "Do not use the WorldReady record to force a learner into university, entrepreneurship, employment or any other pathway.",
      "Do not treat Undecided as misconduct; it requires honest transition planning and exploration, not punishment.",
      "Do not copy private PipuPath journal/reflection content into KHP-OS without deliberate sharing.",
      "Do not let unresolved readiness gaps disappear at graduation; keep them as named transition actions until verified, waived with reason, cancelled or handed over appropriately.",
      "Do not use WorldReady as an automatic gate for graduation, exam entry, school fees or external admission."
    ],
    "exceptions": [
      "A learner who changes pathway may update the pathway plan and supporting references before final close.",
      "A transition action may be waived only by WorldReady coordinating authority with a documented reason; waiver is exceptional and remains auditable.",
      "If a learner cannot complete an action before leaving KNS, the record may close only after a deliberate handover/waiver/cancellation decision appropriate to the action; unresolved risk must remain visible.",
      "Where a learner has legitimate accessibility/support needs, evidence should judge the intended capability fairly rather than demand one presentation style."
    ],
    "escalation": [
      "Repeated SS3 readiness gaps → Sectional Promoter then Academic/Skill Inspector depending domain.",
      "Cross-domain or material transition risk → School Guardian.",
      "Strategic pattern across cohorts → Vision Custodian and Institutional Performance review.",
      "Safeguarding/welfare concern discovered through transition work → System 07 immediately; WorldReady does not investigate safeguarding.",
      "External opportunity/admission/mentor risk → future HPD-015/016 and relevant Parent/Safeguarding controls.",
      "Academic examination readiness problem → Academic Execution; do not hide it inside WorldReady."
    ],
    "recordsEvidence": [
      "WorldReady record and learner/term anchor.",
      "Ten domain reviews with status, evidence summary and reviewer.",
      "Verified WorldReady evidence and source references.",
      "Completed SS3 Personal Project/capstone evidence where applicable.",
      "Verified learner-shared portfolio reference.",
      "Transition pathway, summary and supporting reference.",
      "Transition actions, owners, due dates, evidence and verification.",
      "Final readiness outcome and reasoned review note.",
      "WorldReady event/audit trail."
    ],
    "source": "KNS approved policy HPD-P05, revision 1; master snapshot 3 December 2026. Adapt local terms before school approval."
  },
  "IPA-P01": {
    "purpose": "Create a consistent performance and accountability system that shows expected outcomes, current reality, exceptions and required action.",
    "scope": "Individual, team, operating-system, campus and future network performance management.",
    "principles": [
      "Accountability is ownership plus evidence, not blame.",
      "A small number of meaningful KPIs is better than large volumes of vanity metrics.",
      "Outcome, process and risk indicators should be distinguished.",
      "Critical safeguarding or safety failure cannot be averaged away by good performance elsewhere."
    ],
    "policyStatements": [
      "Role → Responsibility → Process → Task → Evidence → KPI → Exception → Escalation → Resolution → Learning.",
      "Distinguish planned, in progress, completed, verified and exception states.",
      "Leadership reviews evidence, exceptions, overdue actions and decisions; an accountable owner remains responsible.",
      "Every significant role should have a concise scorecard linked to owned outcomes.",
      "Leadership reviews trends, exceptions and overdue improvement actions rather than asking staff to manually recreate information already in systems.",
      "Red or persistent amber performance requires diagnosis and action.",
      "Improvement is verified before closure."
    ],
    "rolesResponsibilities": [
      "Vision Custodian: reviews strategic/campus-level health and reserved decisions.",
      "School Guardian: owns whole-school performance rhythm.",
      "Inspectors/Promoters: own functional and section scorecards.",
      "Role holders: own their defined outcomes and improvement actions."
    ],
    "rules": [
      "Do not create composite scores that hide critical control failure.",
      "Do not change KPI definitions casually to improve reported performance.",
      "Use baseline evidence before locking arbitrary targets where reliable historical data is absent.",
      "Meetings must produce accountable actions where action is required."
    ],
    "exceptions": [
      "A KPI may be temporarily suspended or redefined only through documented governance when the underlying data/definition is materially invalid."
    ],
    "escalation": [
      "Persistent red performance, systemic repeated failure or major strategic risk escalates according to authority and severity."
    ],
    "recordsEvidence": [
      "KPI dictionary.",
      "Role/team/system scorecards.",
      "Performance review actions.",
      "Improvement plans.",
      "Institutional learning records."
    ],
    "source": "KNS approved policy IPA-P01, revision 2; master snapshot 3 December 2026. Adapt local terms before school approval."
  },
  "IPA-P02": {
    "purpose": "To establish the school-wide rules and responsibilities for institutional improvement & learning so that the school can turn school performance evidence into accountable review, improvement and institutional learning.",
    "scope": "This policy applies to KPIs, scorecards, reviews, improvement plans, root-cause analysis, benchmarking and programme evaluation. It governs every school activity materially connected to institutional improvement & learning.",
    "principles": [
      "Measures exist to drive action, not decorate dashboards.",
      "Owners are accountable for both results and corrective action.",
      "Evidence quality matters as much as reported status.",
      "Institutional learning is captured so repeated failures reduce over time."
    ],
    "policyStatements": [
      "Diagnose before intervention, create recovery opportunities where reasonable and safe, preserve institutional memory and use root-cause analysis for repeated problems.",
      "Improve the system rather than repeatedly correcting preventable failures.",
      "The school will manage institutional improvement & learning through a documented, accountable and evidence-based control.",
      "Critical outcomes have defined measures, owners and review rhythms.",
      "Material gaps produce an owned improvement action or accepted risk decision.",
      "Repeated issues trigger root-cause review rather than repeated temporary fixes.",
      "Reviews distinguish evidence, interpretation, decision and action.",
      "This enabling control is reviewed on the school's normal institutional review cycle."
    ],
    "rolesResponsibilities": [
      "School Guardian: owns implementation of this policy, monitors compliance and initiates review when conditions change.",
      "School leadership: reviews performance and assigns corrective action.",
      "KPI/control owners: maintain evidence and explain variance.",
      "Action owners: close agreed improvements with evidence."
    ],
    "rules": [
      "Actions under institutional improvement & learning must follow this approved policy and the governing KHP-OS process rather than informal custom.",
      "A performance status cannot be treated as green without supporting evidence.",
      "Overdue corrective actions remain visible until closed or formally re-decided.",
      "Metric definitions may not be changed retrospectively to improve reported results."
    ],
    "exceptions": [
      "A metric may be temporarily suspended only with a documented reason, owner and replacement evidence path."
    ],
    "escalation": [
      "Persistent critical underperformance escalates to the School Custodian and relevant system owner."
    ],
    "recordsEvidence": [
      "Records directly demonstrating compliance with institutional improvement & learning.",
      "KPI definitions and measurements.",
      "Review minutes and decisions.",
      "Improvement plans and closure evidence.",
      "Root-cause, benchmark and evaluation records."
    ],
    "source": "KNS approved policy IPA-P02, revision 2; master snapshot 3 December 2026. Adapt local terms before school approval."
  },
  "IPA-P03": {
    "purpose": "To establish the school-wide rules and responsibilities for research, evidence & programme evaluation so that the school can turn school performance evidence into accountable review, improvement and institutional learning.",
    "scope": "This policy applies to KPIs, scorecards, reviews, improvement plans, root-cause analysis, benchmarking and programme evaluation. It governs every school activity materially connected to research, evidence & programme evaluation.",
    "principles": [
      "Measures exist to drive action, not decorate dashboards.",
      "Owners are accountable for both results and corrective action.",
      "Evidence quality matters as much as reported status.",
      "Institutional learning is captured so repeated failures reduce over time."
    ],
    "policyStatements": [
      "The school will manage research, evidence & programme evaluation through a documented, accountable and evidence-based control.",
      "Critical outcomes have defined measures, owners and review rhythms.",
      "Material gaps produce an owned improvement action or accepted risk decision.",
      "Repeated issues trigger root-cause review rather than repeated temporary fixes.",
      "Reviews distinguish evidence, interpretation, decision and action.",
      "This enabling control is reviewed on the school's normal institutional review cycle."
    ],
    "rolesResponsibilities": [
      "School Guardian: owns implementation of this policy, monitors compliance and initiates review when conditions change.",
      "School leadership: reviews performance and assigns corrective action.",
      "KPI/control owners: maintain evidence and explain variance.",
      "Action owners: close agreed improvements with evidence."
    ],
    "rules": [
      "Actions under research, evidence & programme evaluation must follow this approved policy and the governing KHP-OS process rather than informal custom.",
      "A performance status cannot be treated as green without supporting evidence.",
      "Overdue corrective actions remain visible until closed or formally re-decided.",
      "Metric definitions may not be changed retrospectively to improve reported results."
    ],
    "exceptions": [
      "A metric may be temporarily suspended only with a documented reason, owner and replacement evidence path."
    ],
    "escalation": [
      "Persistent critical underperformance escalates to the School Custodian and relevant system owner."
    ],
    "recordsEvidence": [
      "Records directly demonstrating compliance with research, evidence & programme evaluation.",
      "KPI definitions and measurements.",
      "Review minutes and decisions.",
      "Improvement plans and closure evidence.",
      "Root-cause, benchmark and evaluation records."
    ],
    "source": "KNS approved policy IPA-P03, revision 1; master snapshot 3 December 2026. Adapt local terms before school approval."
  },
  "LPI-P01": {
    "purpose": "Ensure no learner falls through the cracks and evidence leads to a clear support action, not a label.\n\nEnsure learner difficulty is detected, diagnosed and supported early so no learner quietly falls through the cracks.",
    "scope": "Learner baseline, progress monitoring, risk detection, diagnosis, intervention, reassessment and recovery.",
    "principles": [
      "Diagnosis before intervention.",
      "Recovery before abandonment.",
      "A report describes evidence and next steps, not a child's worth.",
      "A concern is a signal to investigate, not a permanent label on a learner.",
      "Diagnosis should precede structured intervention.",
      "Interventions require an owner, review date and success evidence.",
      "Support intensity should match need and evidence."
    ],
    "policyStatements": [
      "Use Observe → Detect → Diagnose → Intervene → Monitor → Reassess → Close/Escalate → Learn.",
      "Separate observed evidence, detected patterns, possible interpretation, recommended action and insufficient evidence.",
      "Educational diagnosis is not a medical, psychiatric or psychological diagnosis.",
      "Describe strengths and challenges; provide actionable school, student and family support; include Builder Growth Direction when supported.",
      "Learners receive a baseline at entry or meaningful transition points.",
      "Repeated or significant risk signals must trigger structured review.",
      "Intervention plans specify the gap, response, owner, review date and evidence.",
      "Intervention closes only when success criteria are evidenced or the case is formally redirected."
    ],
    "rolesResponsibilities": [
      "Teacher: notices and responds to early learning signals.",
      "Sectional Promoter: coordinates structured intervention.",
      "Academic Inspector: oversees significant/persistent academic support.",
      "School Guardian: handles complex cross-system constraints and institutional support."
    ],
    "rules": [
      "Human review is required before a final parent-facing diagnosis.",
      "Keep educational evidence private and share only with authorised people.",
      "Green, amber, red and critical indicators describe case/support needs, not children's identities.",
      "Do not equate a single score with a learner's full capability.",
      "Do not keep interventions open indefinitely without review.",
      "Do not close an intervention solely because activities were performed.",
      "Parent partnership is used where appropriate without transferring the school's professional responsibility to the parent."
    ],
    "exceptions": [
      "Immediate welfare or safeguarding concerns leave the ordinary academic intervention pathway and follow the relevant protected route."
    ],
    "escalation": [
      "Escalate when progress stalls despite appropriate support, needs exceed available authority/resources, or the concern has safeguarding/welfare dimensions."
    ],
    "recordsEvidence": [
      "Baseline profile.",
      "Risk flag.",
      "Diagnosis record.",
      "Intervention plan and activity evidence.",
      "Reassessment and closure record."
    ],
    "source": "KNS approved policy LPI-P01, revision 2; master snapshot 3 December 2026. Adapt local terms before school approval."
  },
  "LPI-P02": {
    "purpose": "Base progression on documented evidence, support and recovery rather than labels or one isolated result.\n\nMake learner progression decisions from multiple relevant evidence sources, with documented human judgment and required support, rather than from one score or an automatic algorithm.",
    "scope": "End-of-term/end-of-year progression, progression with support, retain/reteach, deferred decision, external review and graduation/transition decisions. The SIS remains the authoritative student/result record.",
    "principles": [
      "Progression is a human educational decision supported by evidence, not an automatic score threshold.",
      "A learner is considered through attainment, foundational gaps, trajectory, intervention evidence, attendance implications, readiness and applicable examination requirements.",
      "A difficult term or intervention history does not become a permanent label on the learner.",
      "High-impact decisions require stronger review and parent partnership.",
      "Support obligations travel with the learner when progression is confirmed with unresolved needs.",
      "Financial/fee status is governed separately and is not an academic readiness criterion."
    ],
    "policyStatements": [
      "Use the approved progression decision and term learner review; diagnose barriers and plan recovery when needed.",
      "Underperformance should lead to feedback, correction, further attempts where possible and reflection.",
      "Academic Inspector or School Guardian may propose a formal progression decision with the required evidence fields.",
      "Retain/reteach, defer-pending-review and external-review decisions require a recorded parent meeting/partnership reference and School Guardian confirmation.",
      "Progress and progress-with-support decisions must state the learner trajectory and any continuing support required.",
      "KHP-OS records the rationale, decision authority and support implications; the SIS remains the system that records the formal class/result progression.",
      "No AI, KSI diagnosis, single examination result, attendance signal or intervention status automatically changes a learner class or progression outcome."
    ],
    "rolesResponsibilities": [
      "Teacher: supplies current learning evidence and intervention history but does not unilaterally determine progression.",
      "Sectional Promoter: coordinates learner support evidence and term review.",
      "Academic Inspector: owns academic progression review and may propose/confirm standard decisions.",
      "School Guardian: confirms high-impact retain/reteach, defer or external-review decisions and resolves institutional constraints.",
      "Parent/guardian: is engaged on high-impact progression decisions through the parent partnership process; parent opinion is recorded but does not replace the school's professional duty.",
      "Vision Custodian: sees strategic patterns, not routine individual progression files, unless a separate strategic/institutional escalation requires involvement."
    ],
    "rules": [
      "Apply the school's approved promotion criteria; do not invent a numeric pass threshold from old handbooks.",
      "Never progress or retain a learner solely from one score/average.",
      "Never let KSI/AI automatically make or confirm a learner-progression decision.",
      "Never use fee/payment status as an academic-readiness criterion.",
      "Never confirm retain/reteach, defer-pending-review or external-review without the required parent-partnership reference and School Guardian confirmation.",
      "Never hide open support needs when confirming progress; record the required support explicitly.",
      "Never treat a progression decision as a medical, psychological or safeguarding diagnosis.",
      "Never overwrite the SIS as the authoritative student/result/class record from KHP-OS."
    ],
    "exceptions": [
      "Where an external examination/regulatory rule controls eligibility or transition, record that requirement and follow the applicable authority.",
      "Where a learner has an unresolved safeguarding/welfare matter affecting attendance/readiness, keep sensitive details in the safeguarding route and use only the minimum academic implication here.",
      "Where evidence is materially incomplete, use defer-pending-review instead of inventing certainty."
    ],
    "escalation": [
      "Standard academic progression uncertainty → Academic Inspector.",
      "Retain/reteach/defer/external-review decision → School Guardian confirmation.",
      "Systemic curriculum/teaching pattern affecting multiple learners → Academic Execution/Institutional Performance review.",
      "Safeguarding/welfare concern → protected Safeguarding/Welfare route.",
      "External examination/regulatory uncertainty → competent examination/regulatory authority."
    ],
    "recordsEvidence": [
      "Attainment evidence/reference from SIS/approved assessment source.",
      "Foundational-gap and trajectory summary.",
      "Intervention/reassessment record where applicable.",
      "Attendance implication reference where relevant.",
      "Applicable examination requirement summary.",
      "Parent meeting/partnership reference for high-impact decisions.",
      "Decision rationale, confirmer and continuing-support record.",
      "SIS progression/update reference outside KHP-OS where applicable."
    ],
    "source": "KNS approved policy LPI-P02, revision 2; master snapshot 3 December 2026. Adapt local terms before school approval."
  },
  "OPS-P01": {
    "purpose": "To establish the school-wide rules and responsibilities for campus operations & readiness so that the school can keep the school safe, ready, functional and properly controlled every operating day.",
    "scope": "This policy applies to campuses, classrooms, utilities, sanitation, facilities, assets, visitors, contractors, technology access, transport interfaces and operational close-out. It governs every school activity materially connected to campus operations & readiness.",
    "principles": [
      "Learner and staff safety comes before convenience.",
      "Readiness is verified, not assumed.",
      "Operational defects have a named owner, severity and resolution path.",
      "Assets and access are traceable.",
      "Preventive maintenance is preferred to repeated emergency repair."
    ],
    "policyStatements": [
      "The school will manage campus operations & readiness through a documented, accountable and evidence-based control.",
      "Each campus completes defined opening, readiness and closing controls.",
      "Safety-critical defects are isolated or mitigated before normal use continues.",
      "Assets are registered, assigned where appropriate and tracked through transfer, repair and disposal.",
      "Visitors and contractors operate under controlled access and supervision.",
      "Technology and physical access are granted only for legitimate duties and removed when no longer required.",
      "This is a critical control: material exceptions require School Custodian oversight."
    ],
    "rolesResponsibilities": [
      "School Guardian: owns implementation of this policy, monitors compliance and initiates review when conditions change.",
      "School Guardian: accountable for campus operational readiness.",
      "Operations/Admin owner: coordinates facilities, access, vendors, utilities and records.",
      "Assigned check owner: completes the required inspection honestly and records exceptions.",
      "All staff: report hazards, failures, losses and unsafe conditions promptly."
    ],
    "rules": [
      "Actions under campus operations & readiness must follow this approved policy and the governing KHP-OS process rather than informal custom.",
      "A failed critical readiness check cannot be silently marked complete.",
      "Unsafe equipment or space must be taken out of use until controlled.",
      "Keys, credentials and privileged access must not be shared informally.",
      "Asset movement requires an identifiable custodian and record.",
      "Maintenance work must record the fault, action, provider and completion evidence."
    ],
    "exceptions": [
      "Temporary workarounds require a risk assessment, named owner, expiry point and follow-up repair."
    ],
    "escalation": [
      "Life-safety, security, water, power, structural or critical technology failures are escalated immediately.",
      "Repeated defects or missed preventive maintenance are escalated to school leadership for root-cause action."
    ],
    "recordsEvidence": [
      "Records directly demonstrating compliance with campus operations & readiness.",
      "Opening, readiness and closing records.",
      "Safety inspections and incident reports.",
      "Asset register and movement history.",
      "Maintenance requests, service evidence and vendor records.",
      "Visitor, access and contractor records."
    ],
    "source": "KNS approved policy OPS-P01, revision 1; master snapshot 3 December 2026. Adapt local terms before school approval."
  },
  "OPS-P02": {
    "purpose": "To establish the school-wide rules and responsibilities for health, safety & facility management so that the school can keep the school safe, ready, functional and properly controlled every operating day.",
    "scope": "This policy applies to campuses, classrooms, utilities, sanitation, facilities, assets, visitors, contractors, technology access, transport interfaces and operational close-out. It governs every school activity materially connected to health, safety & facility management.",
    "principles": [
      "Learner and staff safety comes before convenience.",
      "Readiness is verified, not assumed.",
      "Operational defects have a named owner, severity and resolution path.",
      "Assets and access are traceable.",
      "Preventive maintenance is preferred to repeated emergency repair."
    ],
    "policyStatements": [
      "The school will manage health, safety & facility management through a documented, accountable and evidence-based control.",
      "Each campus completes defined opening, readiness and closing controls.",
      "Safety-critical defects are isolated or mitigated before normal use continues.",
      "Assets are registered, assigned where appropriate and tracked through transfer, repair and disposal.",
      "Visitors and contractors operate under controlled access and supervision.",
      "Technology and physical access are granted only for legitimate duties and removed when no longer required.",
      "This is a critical control: material exceptions require School Custodian oversight."
    ],
    "rolesResponsibilities": [
      "School Guardian: owns implementation of this policy, monitors compliance and initiates review when conditions change.",
      "School Guardian: accountable for campus operational readiness.",
      "Operations/Admin owner: coordinates facilities, access, vendors, utilities and records.",
      "Assigned check owner: completes the required inspection honestly and records exceptions.",
      "All staff: report hazards, failures, losses and unsafe conditions promptly."
    ],
    "rules": [
      "Actions under health, safety & facility management must follow this approved policy and the governing KHP-OS process rather than informal custom.",
      "A failed critical readiness check cannot be silently marked complete.",
      "Unsafe equipment or space must be taken out of use until controlled.",
      "Keys, credentials and privileged access must not be shared informally.",
      "Asset movement requires an identifiable custodian and record.",
      "Maintenance work must record the fault, action, provider and completion evidence."
    ],
    "exceptions": [
      "Temporary workarounds require a risk assessment, named owner, expiry point and follow-up repair."
    ],
    "escalation": [
      "Life-safety, security, water, power, structural or critical technology failures are escalated immediately.",
      "Repeated defects or missed preventive maintenance are escalated to school leadership for root-cause action."
    ],
    "recordsEvidence": [
      "Records directly demonstrating compliance with health, safety & facility management.",
      "Opening, readiness and closing records.",
      "Safety inspections and incident reports.",
      "Asset register and movement history.",
      "Maintenance requests, service evidence and vendor records.",
      "Visitor, access and contractor records."
    ],
    "source": "KNS approved policy OPS-P02, revision 1; master snapshot 3 December 2026. Adapt local terms before school approval."
  },
  "OPS-P03": {
    "purpose": "To establish the school-wide rules and responsibilities for asset, inventory & equipment so that the school can keep the school safe, ready, functional and properly controlled every operating day.",
    "scope": "This policy applies to campuses, classrooms, utilities, sanitation, facilities, assets, visitors, contractors, technology access, transport interfaces and operational close-out. It governs every school activity materially connected to asset, inventory & equipment.",
    "principles": [
      "Learner and staff safety comes before convenience.",
      "Readiness is verified, not assumed.",
      "Operational defects have a named owner, severity and resolution path.",
      "Assets and access are traceable.",
      "Preventive maintenance is preferred to repeated emergency repair."
    ],
    "policyStatements": [
      "Use classrooms, labs, books, studios, tools and equipment carefully and return them in usable condition.",
      "Report damage, danger or malfunction honestly; do not conceal damage.",
      "Appropriate repair or replacement may form part of restorative responsibility.",
      "The school will manage asset, inventory & equipment through a documented, accountable and evidence-based control.",
      "Each campus completes defined opening, readiness and closing controls.",
      "Safety-critical defects are isolated or mitigated before normal use continues.",
      "Assets are registered, assigned where appropriate and tracked through transfer, repair and disposal.",
      "Visitors and contractors operate under controlled access and supervision.",
      "Technology and physical access are granted only for legitimate duties and removed when no longer required.",
      "This control is reviewed by the relevant school leader and escalated when material risk emerges."
    ],
    "rolesResponsibilities": [
      "School Guardian: owns implementation of this policy, monitors compliance and initiates review when conditions change.",
      "School Guardian: accountable for campus operational readiness.",
      "Operations/Admin owner: coordinates facilities, access, vendors, utilities and records.",
      "Assigned check owner: completes the required inspection honestly and records exceptions.",
      "All staff: report hazards, failures, losses and unsafe conditions promptly."
    ],
    "rules": [
      "Actions under asset, inventory & equipment must follow this approved policy and the governing KHP-OS process rather than informal custom.",
      "A failed critical readiness check cannot be silently marked complete.",
      "Unsafe equipment or space must be taken out of use until controlled.",
      "Keys, credentials and privileged access must not be shared informally.",
      "Asset movement requires an identifiable custodian and record.",
      "Maintenance work must record the fault, action, provider and completion evidence."
    ],
    "exceptions": [
      "Temporary workarounds require a risk assessment, named owner, expiry point and follow-up repair."
    ],
    "escalation": [
      "Life-safety, security, water, power, structural or critical technology failures are escalated immediately.",
      "Repeated defects or missed preventive maintenance are escalated to school leadership for root-cause action."
    ],
    "recordsEvidence": [
      "Records directly demonstrating compliance with asset, inventory & equipment.",
      "Opening, readiness and closing records.",
      "Safety inspections and incident reports.",
      "Asset register and movement history.",
      "Maintenance requests, service evidence and vendor records.",
      "Visitor, access and contractor records."
    ],
    "source": "KNS approved policy OPS-P03, revision 2; master snapshot 3 December 2026. Adapt local terms before school approval."
  },
  "OPS-P04": {
    "purpose": "To establish the school-wide rules and responsibilities for access, visitor & contractor so that the school can keep the school safe, ready, functional and properly controlled every operating day.",
    "scope": "This policy applies to campuses, classrooms, utilities, sanitation, facilities, assets, visitors, contractors, technology access, transport interfaces and operational close-out. It governs every school activity materially connected to access, visitor & contractor.",
    "principles": [
      "Learner and staff safety comes before convenience.",
      "Readiness is verified, not assumed.",
      "Operational defects have a named owner, severity and resolution path.",
      "Assets and access are traceable.",
      "Preventive maintenance is preferred to repeated emergency repair."
    ],
    "policyStatements": [
      "The school will manage access, visitor & contractor through a documented, accountable and evidence-based control.",
      "Each campus completes defined opening, readiness and closing controls.",
      "Safety-critical defects are isolated or mitigated before normal use continues.",
      "Assets are registered, assigned where appropriate and tracked through transfer, repair and disposal.",
      "Visitors and contractors operate under controlled access and supervision.",
      "Technology and physical access are granted only for legitimate duties and removed when no longer required.",
      "This is a critical control: material exceptions require School Custodian oversight."
    ],
    "rolesResponsibilities": [
      "School Guardian: owns implementation of this policy, monitors compliance and initiates review when conditions change.",
      "School Guardian: accountable for campus operational readiness.",
      "Operations/Admin owner: coordinates facilities, access, vendors, utilities and records.",
      "Assigned check owner: completes the required inspection honestly and records exceptions.",
      "All staff: report hazards, failures, losses and unsafe conditions promptly."
    ],
    "rules": [
      "Actions under access, visitor & contractor must follow this approved policy and the governing KHP-OS process rather than informal custom.",
      "A failed critical readiness check cannot be silently marked complete.",
      "Unsafe equipment or space must be taken out of use until controlled.",
      "Keys, credentials and privileged access must not be shared informally.",
      "Asset movement requires an identifiable custodian and record.",
      "Maintenance work must record the fault, action, provider and completion evidence."
    ],
    "exceptions": [
      "Temporary workarounds require a risk assessment, named owner, expiry point and follow-up repair."
    ],
    "escalation": [
      "Life-safety, security, water, power, structural or critical technology failures are escalated immediately.",
      "Repeated defects or missed preventive maintenance are escalated to school leadership for root-cause action."
    ],
    "recordsEvidence": [
      "Records directly demonstrating compliance with access, visitor & contractor.",
      "Opening, readiness and closing records.",
      "Safety inspections and incident reports.",
      "Asset register and movement history.",
      "Maintenance requests, service evidence and vendor records.",
      "Visitor, access and contractor records."
    ],
    "source": "KNS approved policy OPS-P04, revision 1; master snapshot 3 December 2026. Adapt local terms before school approval."
  },
  "OPS-P05": {
    "purpose": "To establish the school-wide rules and responsibilities for technology operations & access so that the school can keep the school safe, ready, functional and properly controlled every operating day.",
    "scope": "This policy applies to campuses, classrooms, utilities, sanitation, facilities, assets, visitors, contractors, technology access, transport interfaces and operational close-out. It governs every school activity materially connected to technology operations & access.",
    "principles": [
      "Learner and staff safety comes before convenience.",
      "Readiness is verified, not assumed.",
      "Operational defects have a named owner, severity and resolution path.",
      "Assets and access are traceable.",
      "Preventive maintenance is preferred to repeated emergency repair."
    ],
    "policyStatements": [
      "The school will manage technology operations & access through a documented, accountable and evidence-based control.",
      "Each campus completes defined opening, readiness and closing controls.",
      "Safety-critical defects are isolated or mitigated before normal use continues.",
      "Assets are registered, assigned where appropriate and tracked through transfer, repair and disposal.",
      "Visitors and contractors operate under controlled access and supervision.",
      "Technology and physical access are granted only for legitimate duties and removed when no longer required.",
      "This is a critical control: material exceptions require School Custodian oversight."
    ],
    "rolesResponsibilities": [
      "School Guardian: owns implementation of this policy, monitors compliance and initiates review when conditions change.",
      "School Guardian: accountable for campus operational readiness.",
      "Operations/Admin owner: coordinates facilities, access, vendors, utilities and records.",
      "Assigned check owner: completes the required inspection honestly and records exceptions.",
      "All staff: report hazards, failures, losses and unsafe conditions promptly."
    ],
    "rules": [
      "Actions under technology operations & access must follow this approved policy and the governing KHP-OS process rather than informal custom.",
      "A failed critical readiness check cannot be silently marked complete.",
      "Unsafe equipment or space must be taken out of use until controlled.",
      "Keys, credentials and privileged access must not be shared informally.",
      "Asset movement requires an identifiable custodian and record.",
      "Maintenance work must record the fault, action, provider and completion evidence."
    ],
    "exceptions": [
      "Temporary workarounds require a risk assessment, named owner, expiry point and follow-up repair."
    ],
    "escalation": [
      "Life-safety, security, water, power, structural or critical technology failures are escalated immediately.",
      "Repeated defects or missed preventive maintenance are escalated to school leadership for root-cause action."
    ],
    "recordsEvidence": [
      "Records directly demonstrating compliance with technology operations & access.",
      "Opening, readiness and closing records.",
      "Safety inspections and incident reports.",
      "Asset register and movement history.",
      "Maintenance requests, service evidence and vendor records.",
      "Visitor, access and contractor records."
    ],
    "source": "KNS approved policy OPS-P05, revision 1; master snapshot 3 December 2026. Adapt local terms before school approval."
  },
  "OPS-P06": {
    "purpose": "To establish the school-wide rules and responsibilities for school transport operations so that the school can keep the school safe, ready, functional and properly controlled every operating day.",
    "scope": "This policy applies to campuses, classrooms, utilities, sanitation, facilities, assets, visitors, contractors, technology access, transport interfaces and operational close-out. It governs every school activity materially connected to school transport operations.",
    "principles": [
      "Learner and staff safety comes before convenience.",
      "Readiness is verified, not assumed.",
      "Operational defects have a named owner, severity and resolution path.",
      "Assets and access are traceable.",
      "Preventive maintenance is preferred to repeated emergency repair."
    ],
    "policyStatements": [
      "The school will manage school transport operations through a documented, accountable and evidence-based control.",
      "Each campus completes defined opening, readiness and closing controls.",
      "Safety-critical defects are isolated or mitigated before normal use continues.",
      "Assets are registered, assigned where appropriate and tracked through transfer, repair and disposal.",
      "Visitors and contractors operate under controlled access and supervision.",
      "Technology and physical access are granted only for legitimate duties and removed when no longer required.",
      "This control is reviewed by the relevant school leader and escalated when material risk emerges."
    ],
    "rolesResponsibilities": [
      "School Guardian: owns implementation of this policy, monitors compliance and initiates review when conditions change.",
      "School Guardian: accountable for campus operational readiness.",
      "Operations/Admin owner: coordinates facilities, access, vendors, utilities and records.",
      "Assigned check owner: completes the required inspection honestly and records exceptions.",
      "All staff: report hazards, failures, losses and unsafe conditions promptly."
    ],
    "rules": [
      "Actions under school transport operations must follow this approved policy and the governing KHP-OS process rather than informal custom.",
      "A failed critical readiness check cannot be silently marked complete.",
      "Unsafe equipment or space must be taken out of use until controlled.",
      "Keys, credentials and privileged access must not be shared informally.",
      "Asset movement requires an identifiable custodian and record.",
      "Maintenance work must record the fault, action, provider and completion evidence."
    ],
    "exceptions": [
      "Temporary workarounds require a risk assessment, named owner, expiry point and follow-up repair."
    ],
    "escalation": [
      "Life-safety, security, water, power, structural or critical technology failures are escalated immediately.",
      "Repeated defects or missed preventive maintenance are escalated to school leadership for root-cause action."
    ],
    "recordsEvidence": [
      "Records directly demonstrating compliance with school transport operations.",
      "Opening, readiness and closing records.",
      "Safety inspections and incident reports.",
      "Asset register and movement history.",
      "Maintenance requests, service evidence and vendor records.",
      "Visitor, access and contractor records."
    ],
    "source": "KNS approved policy OPS-P06, revision 1; master snapshot 3 December 2026. Adapt local terms before school approval."
  },
  "PAR-P01": {
    "purpose": "To establish the school-wide rules and responsibilities for admissions & placement so that the school can create a clear, fair and trustworthy learner-family journey from enquiry through admission, partnership and exit.",
    "scope": "This policy applies to prospective families, enrolled families, learners, admissions, consent, communication, complaints, retention, withdrawal and alumni handover. It governs every school activity materially connected to admissions & placement.",
    "principles": [
      "Families receive accurate information and consistent treatment.",
      "Admission decisions are evidence-based and free from improper influence.",
      "Consent and learner information are handled deliberately and confidentially.",
      "Complaints are heard without retaliation and resolved through a clear path.",
      "Important family interactions leave an appropriate record."
    ],
    "policyStatements": [
      "The school will manage admissions & placement through a documented, accountable and evidence-based control.",
      "The school defines what information, evidence and decisions are required at each stage of the family journey.",
      "No learner is represented as admitted until the authorised admission decision and required confirmation are complete.",
      "Parents receive clear expectations on fees, participation, communication and school policies.",
      "Complaints and concerns are acknowledged, assigned, resolved and escalated where necessary.",
      "Withdrawal and exit records protect continuity, accountability and learner information.",
      "This is a critical control: material exceptions require School Custodian oversight."
    ],
    "rolesResponsibilities": [
      "School Guardian: owns implementation of this policy, monitors compliance and initiates review when conditions change.",
      "School Guardian: accountable for admission integrity and serious parent escalations.",
      "Admissions/Admin owner: manages records, communication and handovers.",
      "Relevant academic/section leader: contributes evidence to placement or learner-related decisions.",
      "All staff: communicate respectfully and route matters to the correct owner rather than making unauthorised promises."
    ],
    "rules": [
      "Actions under admissions & placement must follow this approved policy and the governing KHP-OS process rather than informal custom.",
      "Admission, scholarship, fee or placement promises require authorised approval.",
      "Consent must be specific enough for the activity or information use concerned.",
      "Material complaints must have a recorded owner and status.",
      "Sensitive learner/family information is shared only on a legitimate need-to-know basis.",
      "Parent communication must not contradict approved school policy or financial authority."
    ],
    "exceptions": [
      "Urgent learner welfare matters may bypass normal communication sequencing, but safeguarding and documentation requirements still apply."
    ],
    "escalation": [
      "Safeguarding, discrimination, serious misconduct, legal or financial allegations move immediately to the relevant protected pathway.",
      "Unresolved complaints escalate to the next authorised uninvolved role."
    ],
    "recordsEvidence": [
      "Records directly demonstrating compliance with admissions & placement.",
      "Enquiry, application and admission records.",
      "Assessment, placement and decision evidence.",
      "Consent and family-information records.",
      "Parent communication, meeting and complaint logs.",
      "Withdrawal, re-enrolment and exit records."
    ],
    "source": "KNS approved policy PAR-P01, revision 1; master snapshot 3 December 2026. Adapt local terms before school approval."
  },
  "PAR-P02": {
    "purpose": "Form a truthful, respectful partnership between school and families in the learner's development.\n\nDefine a clear, respectful partnership between KNS and families so communication supports learner progress and institutional trust.",
    "scope": "Routine parent communication, parent responsibilities, meetings, forums, education, feedback and learner-related partnership.",
    "principles": [
      "Parents are partners in formation, not directors of pedagogy.",
      "Children are humans in formation whose dignity remains protected.",
      "Parents deserve clarity, dignity and truthful information.",
      "Communication should use approved channels and preserve institutional memory.",
      "Teachers are professionals, not 24/7 personal support lines.",
      "Parents and school have different but complementary responsibilities."
    ],
    "policyStatements": [
      "Communicate clear evidence of progress, strengths, challenges and actionable support.",
      "Listen respectfully, clarify facts, identify authority, explain the school's position, escalate unresolved concerns and document material outcomes.",
      "Payment or external pressure does not purchase different learning, discipline or financial rules.",
      "KNS communicates significant learner, programme and institutional information through defined channels.",
      "Important communication requiring action or acknowledgement should be recorded in KHP-OS or the designated source of truth.",
      "Parents receive explanation of KNS philosophy and distinctive programmes during onboarding and continuing education.",
      "Concerns are routed to the lowest appropriate owner and escalated when necessary."
    ],
    "rolesResponsibilities": [
      "School Guardian: owns whole-school parent experience.",
      "Sectional Promoters: own most learner/section parent issues.",
      "Teachers/facilitators: provide appropriate classroom/programme information within boundaries.",
      "Parents: provide accurate information, support agreed actions and use respectful approved channels."
    ],
    "rules": [
      "Teachers should not privately change formal sanctions or financial rules under pressure.",
      "Fee and billing conversations go through authorised administration/finance, not students or classroom teachers.",
      "WhatsApp may deliver communication but must not become the only institutional record for material matters.",
      "Do not disclose another learner's confidential information while resolving a concern.",
      "Do not bypass safeguarding procedures through ordinary parent communication.",
      "Boundaries on timing and channels should be communicated clearly."
    ],
    "exceptions": [
      "Emergency or safeguarding communication may use the fastest safe channel and follow the specialised process."
    ],
    "escalation": [
      "Unresolved academic concerns follow Teacher → Sectional Promoter → Academic Inspector → School Guardian.",
      "Skills concerns follow Facilitator → Skill Inspector → School Guardian.",
      "Institutional matters reach the Vision Custodian only when delegated school authority cannot resolve them."
    ],
    "recordsEvidence": [
      "Communication record.",
      "Parent meeting record.",
      "Parent education/forum record.",
      "Feedback and action record."
    ],
    "source": "KNS approved policy PAR-P02, revision 4; master snapshot 3 December 2026. Adapt local terms before school approval."
  },
  "PAR-P03": {
    "purpose": "Resolve parent concerns using evidence, respectful communication and rightful authority.\n\nTo establish the school-wide rules and responsibilities for parent complaints & resolution so that the school can create a clear, fair and trustworthy learner-family journey from enquiry through admission, partnership and exit.",
    "scope": "This policy applies to prospective families, enrolled families, learners, admissions, consent, communication, complaints, retention, withdrawal and alumni handover. It governs every school activity materially connected to parent complaints & resolution.",
    "principles": [
      "Families receive accurate information and consistent treatment.",
      "Admission decisions are evidence-based and free from improper influence.",
      "Consent and learner information are handled deliberately and confidentially.",
      "Complaints are heard without retaliation and resolved through a clear path.",
      "Important family interactions leave an appropriate record."
    ],
    "policyStatements": [
      "Listen → clarify facts → identify governing authority → explain → escalate → document commitments and outcome.",
      "Criticism is data to examine, not an emergency to react to.",
      "The school will manage parent complaints & resolution through a documented, accountable and evidence-based control.",
      "The school defines what information, evidence and decisions are required at each stage of the family journey.",
      "No learner is represented as admitted until the authorised admission decision and required confirmation are complete.",
      "Parents receive clear expectations on fees, participation, communication and school policies.",
      "Complaints and concerns are acknowledged, assigned, resolved and escalated where necessary.",
      "Withdrawal and exit records protect continuity, accountability and learner information.",
      "This is a critical control: material exceptions require School Custodian oversight."
    ],
    "rolesResponsibilities": [
      "School Guardian: owns implementation of this policy, monitors compliance and initiates review when conditions change.",
      "School Guardian: accountable for admission integrity and serious parent escalations.",
      "Admissions/Admin owner: manages records, communication and handovers.",
      "Relevant academic/section leader: contributes evidence to placement or learner-related decisions.",
      "All staff: communicate respectfully and route matters to the correct owner rather than making unauthorised promises."
    ],
    "rules": [
      "Do not dismiss legitimate concerns, promise unauthorised exceptions or negotiate away learning and dignity standards.",
      "Actions under parent complaints & resolution must follow this approved policy and the governing KHP-OS process rather than informal custom.",
      "Admission, scholarship, fee or placement promises require authorised approval.",
      "Consent must be specific enough for the activity or information use concerned.",
      "Material complaints must have a recorded owner and status.",
      "Sensitive learner/family information is shared only on a legitimate need-to-know basis.",
      "Parent communication must not contradict approved school policy or financial authority."
    ],
    "exceptions": [
      "Urgent learner welfare matters may bypass normal communication sequencing, but safeguarding and documentation requirements still apply."
    ],
    "escalation": [
      "Safeguarding, discrimination, serious misconduct, legal or financial allegations move immediately to the relevant protected pathway.",
      "Unresolved complaints escalate to the next authorised uninvolved role."
    ],
    "recordsEvidence": [
      "Records directly demonstrating compliance with parent complaints & resolution.",
      "Enquiry, application and admission records.",
      "Assessment, placement and decision evidence.",
      "Consent and family-information records.",
      "Parent communication, meeting and complaint logs.",
      "Withdrawal, re-enrolment and exit records."
    ],
    "source": "KNS approved policy PAR-P03, revision 2; master snapshot 3 December 2026. Adapt local terms before school approval."
  },
  "PAR-P04": {
    "purpose": "To establish the school-wide rules and responsibilities for parent consent, student information & media permission so that the school can create a clear, fair and trustworthy learner-family journey from enquiry through admission, partnership and exit.",
    "scope": "This policy applies to prospective families, enrolled families, learners, admissions, consent, communication, complaints, retention, withdrawal and alumni handover. It governs every school activity materially connected to parent consent, student information & media permission.",
    "principles": [
      "Families receive accurate information and consistent treatment.",
      "Admission decisions are evidence-based and free from improper influence.",
      "Consent and learner information are handled deliberately and confidentially.",
      "Complaints are heard without retaliation and resolved through a clear path.",
      "Important family interactions leave an appropriate record."
    ],
    "policyStatements": [
      "The school will manage parent consent, student information & media permission through a documented, accountable and evidence-based control.",
      "The school defines what information, evidence and decisions are required at each stage of the family journey.",
      "No learner is represented as admitted until the authorised admission decision and required confirmation are complete.",
      "Parents receive clear expectations on fees, participation, communication and school policies.",
      "Complaints and concerns are acknowledged, assigned, resolved and escalated where necessary.",
      "Withdrawal and exit records protect continuity, accountability and learner information.",
      "This is a critical control: material exceptions require School Custodian oversight."
    ],
    "rolesResponsibilities": [
      "School Guardian: owns implementation of this policy, monitors compliance and initiates review when conditions change.",
      "School Guardian: accountable for admission integrity and serious parent escalations.",
      "Admissions/Admin owner: manages records, communication and handovers.",
      "Relevant academic/section leader: contributes evidence to placement or learner-related decisions.",
      "All staff: communicate respectfully and route matters to the correct owner rather than making unauthorised promises."
    ],
    "rules": [
      "Actions under parent consent, student information & media permission must follow this approved policy and the governing KHP-OS process rather than informal custom.",
      "Admission, scholarship, fee or placement promises require authorised approval.",
      "Consent must be specific enough for the activity or information use concerned.",
      "Material complaints must have a recorded owner and status.",
      "Sensitive learner/family information is shared only on a legitimate need-to-know basis.",
      "Parent communication must not contradict approved school policy or financial authority."
    ],
    "exceptions": [
      "Urgent learner welfare matters may bypass normal communication sequencing, but safeguarding and documentation requirements still apply."
    ],
    "escalation": [
      "Safeguarding, discrimination, serious misconduct, legal or financial allegations move immediately to the relevant protected pathway.",
      "Unresolved complaints escalate to the next authorised uninvolved role."
    ],
    "recordsEvidence": [
      "Records directly demonstrating compliance with parent consent, student information & media permission.",
      "Enquiry, application and admission records.",
      "Assessment, placement and decision evidence.",
      "Consent and family-information records.",
      "Parent communication, meeting and complaint logs.",
      "Withdrawal, re-enrolment and exit records."
    ],
    "source": "KNS approved policy PAR-P04, revision 1; master snapshot 3 December 2026. Adapt local terms before school approval."
  },
  "PAR-P05": {
    "purpose": "To establish the school-wide rules and responsibilities for re-enrolment, withdrawal & learner exit so that the school can create a clear, fair and trustworthy learner-family journey from enquiry through admission, partnership and exit.",
    "scope": "This policy applies to prospective families, enrolled families, learners, admissions, consent, communication, complaints, retention, withdrawal and alumni handover. It governs every school activity materially connected to re-enrolment, withdrawal & learner exit.",
    "principles": [
      "Families receive accurate information and consistent treatment.",
      "Admission decisions are evidence-based and free from improper influence.",
      "Consent and learner information are handled deliberately and confidentially.",
      "Complaints are heard without retaliation and resolved through a clear path.",
      "Important family interactions leave an appropriate record."
    ],
    "policyStatements": [
      "The school will manage re-enrolment, withdrawal & learner exit through a documented, accountable and evidence-based control.",
      "The school defines what information, evidence and decisions are required at each stage of the family journey.",
      "No learner is represented as admitted until the authorised admission decision and required confirmation are complete.",
      "Parents receive clear expectations on fees, participation, communication and school policies.",
      "Complaints and concerns are acknowledged, assigned, resolved and escalated where necessary.",
      "Withdrawal and exit records protect continuity, accountability and learner information.",
      "This control is reviewed by the relevant school leader and escalated when material risk emerges."
    ],
    "rolesResponsibilities": [
      "School Guardian: owns implementation of this policy, monitors compliance and initiates review when conditions change.",
      "School Guardian: accountable for admission integrity and serious parent escalations.",
      "Admissions/Admin owner: manages records, communication and handovers.",
      "Relevant academic/section leader: contributes evidence to placement or learner-related decisions.",
      "All staff: communicate respectfully and route matters to the correct owner rather than making unauthorised promises."
    ],
    "rules": [
      "Actions under re-enrolment, withdrawal & learner exit must follow this approved policy and the governing KHP-OS process rather than informal custom.",
      "Admission, scholarship, fee or placement promises require authorised approval.",
      "Consent must be specific enough for the activity or information use concerned.",
      "Material complaints must have a recorded owner and status.",
      "Sensitive learner/family information is shared only on a legitimate need-to-know basis.",
      "Parent communication must not contradict approved school policy or financial authority."
    ],
    "exceptions": [
      "Urgent learner welfare matters may bypass normal communication sequencing, but safeguarding and documentation requirements still apply."
    ],
    "escalation": [
      "Safeguarding, discrimination, serious misconduct, legal or financial allegations move immediately to the relevant protected pathway.",
      "Unresolved complaints escalate to the next authorised uninvolved role."
    ],
    "recordsEvidence": [
      "Records directly demonstrating compliance with re-enrolment, withdrawal & learner exit.",
      "Enquiry, application and admission records.",
      "Assessment, placement and decision evidence.",
      "Consent and family-information records.",
      "Parent communication, meeting and complaint logs.",
      "Withdrawal, re-enrolment and exit records."
    ],
    "source": "KNS approved policy PAR-P05, revision 1; master snapshot 3 December 2026. Adapt local terms before school approval."
  },
  "PEO-P01": {
    "purpose": "Ensure KNS recruits only when a real institutional need exists, selects people using relevant evidence, protects children and candidate dignity, and appoints only candidates who complete the governed safer-recruitment pathway.",
    "scope": "Workforce requests, vacancy approval, recruitment advertising/briefs, candidate applications, screening, interview/demonstration, conditional selection, safer-recruitment clearance and handoff into PEO-005 Appointment & Documentation. Vision Custodian appointment remains outside internal school recruitment.",
    "principles": [
      "Recruitment begins with an approved institutional need, not merely because a manager likes a candidate.",
      "The active Role Charter defines the outcomes, authority and accountability of the role being recruited.",
      "Selection is evidence-based and job-relevant; no hidden numerical score, popularity vote, personal relationship or founder preference may substitute for evidence.",
      "Candidate dignity, equal opportunity and data minimisation apply throughout recruitment; irrelevant personal characteristics must not be used to decide suitability.",
      "Working with children creates a higher duty of care: conditional selection is not appointment and safer-recruitment clearance must finish first.",
      "A candidate declaration never substitutes for independent verification where an external check or reference is required.",
      "Recruitment information is restricted operational data. Store outcomes and evidence references in KHP-OS; do not copy unnecessary sensitive source documents into the workspace.",
      "If KNS uses a third-party recruiter or labour contractor, the provider must meet applicable licensing/authorisation requirements and KNS remains responsible for its own safeguarding clearance.",
      "Appointment is the handoff into the existing O7 staff/onboarding engine; recruitment does not bypass onboarding, Role Charter, account linkage or deployment controls."
    ],
    "policyStatements": [
      "Hire for alignment and train for skill; assess coachability, self-regulation, respect for dignity, guided struggle and willingness to work inside the shared system.",
      "Make role mission, owned outcomes, reporting lines, decision rights and KPIs explicit.",
      "Every workforce request states the role, reason, need type, desired start date and alternatives considered; budget reference is recorded where applicable.",
      "School Guardian may plan/recruit ordinary school roles. School Guardian recruitment decisions are reserved to the Vision Custodian. Vision Custodian appointment requires external/company governance.",
      "An approved workforce request creates one governed vacancy. The vacancy may not open until its title, role outcomes, minimum requirements and safeguarding statement are complete.",
      "Applications move through explicit stages: Applied → Screening → Interview → Conditional Selection → Clearance → Cleared → Appointed, or a documented Declined/Withdrawn route.",
      "Screening and interview decisions require specific evidence. Interview/demonstration evidence recommending progression is required before conditional selection.",
      "Conflicting adverse evidence cannot be silently ignored; the competent decision-maker records the reason for progression or stops the application.",
      "Conditional selection means the candidate appears suitable subject to safer-recruitment clearance. It is not an unconditional appointment promise.",
      "Clearance uses the current controlled requirement register. Mandatory non-waivable checks must be verified; Needs Review or Not Clear blocks clearance completion.",
      "External background/character/safeguarding checks must use the lawful, appropriate source available for the role and current regulatory context. KHP-OS records the check type/outcome/evidence reference rather than inventing legal validity.",
      "Only a Cleared candidate may be converted into an O7 staff appointment record. The staff record then follows normal onboarding, account-linkage, readiness and activation controls.",
      "Candidate rejection/withdrawal reasons are recorded professionally and should avoid unnecessary sensitive detail.",
      "Recruitment records must be retained/accessed according to GOV-P03 Records, Data & Confidentiality controls when activated; until then, service-role restriction and data minimisation are mandatory interim controls."
    ],
    "rolesResponsibilities": [
      "Vision Custodian: approves School Guardian workforce/recruitment decisions, governs senior appointments and routes Vision Custodian appointment to company governance.",
      "School Guardian: owns workforce planning and recruitment execution, verifies need, vacancy readiness, evidence-based selection, safer-recruitment clearance and appointment authority for roles within scope.",
      "Academic Inspector / Skill Inspector / Sectional Promoter: participate as functional evaluators when relevant, providing role-specific competence evidence rather than making unsupported final appointments.",
      "Candidate: provides accurate application information, participates in role-relevant selection and supplies lawful evidence/consents required for verification.",
      "Admin/designated recruitment support: coordinates scheduling, records and evidence references without becoming the final suitability authority unless separately authorised.",
      "Safeguarding function: defines/assures child-protection clearance requirements and escalates concerns through the specialised safeguarding route where required.",
      "Third-party recruiter/provider: may source candidates where lawfully engaged, but cannot waive KNS selection or safeguarding requirements."
    ],
    "rules": [
      "Do not recruit without an approved workforce request and active Role Charter.",
      "Do not write a vacancy around a preferred individual after the fact.",
      "Do not request or record personal data that is irrelevant to the role or required lawful checks.",
      "Do not use protected/irrelevant personal characteristics as selection criteria.",
      "Do not move a candidate to interview without recorded screening evidence.",
      "Do not conditionally select without interview or demonstration evidence recommending progression.",
      "Do not treat Conditional Selection as Appointment.",
      "Do not complete clearance while any mandatory item is unresolved, Not Clear or Needs Review.",
      "Do not waive a non-waivable safer-recruitment control.",
      "Do not appoint a candidate who has not reached Cleared.",
      "Do not let a third-party recruiter substitute its screening for KNS safeguarding clearance.",
      "Do not create a Vision Custodian appointment through internal school recruitment.",
      "Do not copy highly sensitive external-source documents into KHP-OS when an authorised reference/outcome is sufficient."
    ],
    "exceptions": [
      "Urgent temporary coverage may change sourcing speed but does not remove mandatory safeguarding/clearance before unsupervised child-facing deployment.",
      "Where a particular external check is unavailable or legally uncertain, mark the check Needs Review and obtain the appropriate safeguarding/legal/regulatory decision; do not silently convert absence of evidence into Verified.",
      "Where a role legitimately has no formal qualification requirement, verify the role-relevant experience/competence claims instead of fabricating a certificate requirement.",
      "A candidate may withdraw at any stage before appointment; record withdrawal without adverse inference.",
      "An approved workforce request can be closed without hire if the need disappears; the decision remains auditable."
    ],
    "escalation": [
      "School Guardian role recruitment → Vision Custodian.",
      "Vision Custodian appointment → external/company governance.",
      "Safeguarding concern or adverse child-protection information → designated safeguarding route; recruitment decision pauses as appropriate.",
      "Uncertain legal permissibility of a background check or candidate-data use → qualified legal/data-protection review.",
      "Budget/financial authority exception → FIN governance when activated; record the reference rather than bypassing workforce approval.",
      "Repeated inability to fill a critical role → Workforce Planning + succession/development review, not lowered safeguarding standards."
    ],
    "recordsEvidence": [
      "Workforce request and approval/decline rationale.",
      "Active Role Charter reference and vacancy brief.",
      "Candidate identity/contact/application record with minimal necessary personal data.",
      "Screening, interview, demonstration and reference-review evidence.",
      "Conditional-selection decision trail.",
      "Safer-recruitment clearance items, outcomes and evidence references.",
      "External check/reference identifiers where appropriate, without unnecessary sensitive document copies.",
      "Cleared/declined/withdrawn/appointed stage history.",
      "O7 staff appointment ID created from the cleared application.",
      "Recruitment event/audit trail."
    ],
    "source": "KNS approved policy PEO-P01, revision 2; master snapshot 3 December 2026. Adapt local terms before school approval."
  },
  "PEO-P02": {
    "purpose": "Establish the KAEC Staff Operating Code and professional standards in daily work.\n\nSet the professional conduct standard expected from every KNS staff member and facilitator.",
    "scope": "All employees, facilitators, temporary staff, leaders and adults acting in an official KNS capacity.",
    "principles": [
      "Professional authority is exercised for learner and institutional benefit.",
      "Dignity, fairness, reliability and appropriate boundaries are non-negotiable.",
      "Staff behaviour must support KNS values and safeguarding responsibilities.",
      "Accountability applies to leaders and staff alike."
    ],
    "policyStatements": [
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
      "Staff must act respectfully, fulfil assigned responsibilities and protect confidential information.",
      "Staff must maintain appropriate professional boundaries with learners and families.",
      "Staff must report safeguarding, safety, fraud or serious institutional concerns through the appropriate route.",
      "Staff must not misuse authority, institutional resources or confidential access."
    ],
    "rolesResponsibilities": [
      "School Guardian: owns whole-school professional standards.",
      "Direct leaders: model standards, coach early and address breaches fairly.",
      "Staff: understand and comply with applicable standards and policies."
    ],
    "rules": [
      "No gossip, manipulation, humiliation, intimidation or fear-based control.",
      "Communicate factually and calmly; protect teaching time, learner dignity and confidentiality.",
      "Correct decisions and practice, not personality or worth.",
      "No harassment, humiliation, discrimination, exploitation, retaliation, fraud or deliberate falsification of institutional records.",
      "No unauthorised disclosure of learner, staff or institutional confidential information.",
      "No deliberate bypass of safeguarding or financial controls.",
      "Conflicts of interest must be disclosed where relevant."
    ],
    "exceptions": [
      "Professional judgement may require context-specific action, but never an exception to safeguarding, lawful obligations or basic dignity."
    ],
    "escalation": [
      "Serious misconduct, repeated refusal to comply, safeguarding concerns or alleged abuse of authority move into the appropriate formal process."
    ],
    "recordsEvidence": [
      "Policy acknowledgement.",
      "Performance/coaching records where relevant.",
      "Formal grievance or disciplinary records where triggered."
    ],
    "source": "KNS approved policy PEO-P02, revision 2; master snapshot 3 December 2026. Adapt local terms before school approval."
  },
  "PEO-P03": {
    "purpose": "Ensure appointed KNS staff become genuinely ready to execute their role before full operational deployment.",
    "scope": "All appointed employees, facilitators, contractors, volunteers, interns and temporary staff who require an operating role in KNS.",
    "principles": [
      "Onboarding is certification, not a ceremonial orientation.",
      "Role clarity must precede accountability.",
      "Safeguarding and professional-boundary induction are non-waivable controls.",
      "System access does not by itself make a person operationally ready.",
      "Evidence of readiness matters more than attendance at an induction session."
    ],
    "policyStatements": [
      "Use induction as a real alignment filter; make expectations, observation, coaching and non-negotiables clear early.",
      "Support staff in learning; alignment is not optional.",
      "Every appointed staff member receives a staff record and role-specific onboarding requirements before operational activation.",
      "Mandatory onboarding requirements must be completed or, only where explicitly waivable, formally waived by authorised leadership.",
      "A staff member becomes Ready only when mandatory onboarding is complete, the required KHP-OS account/organisation access exists and the intended role has an active Role Charter.",
      "Operational role activation is explicit and auditable; it is not inferred from possession of a login.",
      "Probation/review dates may be recorded, but employment terms, statutory requirements and legal documentation remain governed by the applicable appointment/legal controls rather than invented by KHP-OS."
    ],
    "rolesResponsibilities": [
      "School Guardian: owns whole-school onboarding and deployment readiness.",
      "Vision Custodian: governs senior/exceptional appointments and may act where School Guardian authority is unavailable or insufficient.",
      "Inspectors and other reporting leaders: verify onboarding within their reporting chain where authorised.",
      "Appointed staff: complete required learning, acknowledgements and evidence honestly before deployment."
    ],
    "rules": [
      "Do not activate an operating-role assignment while mandatory onboarding remains incomplete.",
      "Do not waive a requirement marked non-waivable.",
      "Do not store salary, health information, identity-document images, background-check detail or other unnecessary sensitive personnel data in the standard People workspace.",
      "The account email used for linkage must match an existing KHP-OS account before account linkage succeeds.",
      "Active organisation access and an active Role Charter are required before operational activation."
    ],
    "exceptions": [
      "A requirement explicitly marked waivable may be waived only by School Guardian or Vision Custodian with a recorded reason.",
      "Emergency temporary coverage is governed through delegation/backup arrangements and does not silently convert an unready appointee into a certified role holder."
    ],
    "escalation": [
      "Overdue onboarding → relevant reporting leader and School Guardian.",
      "Blocked account/access or missing Role Charter → responsible system owner/School Guardian.",
      "Any safeguarding concern discovered during onboarding leaves the standard People route and follows the restricted safeguarding process.",
      "Employment/legal uncertainty → appropriate qualified administrative/legal review before activation where required."
    ],
    "recordsEvidence": [
      "Staff appointment record.",
      "Role-specific onboarding checklist and evidence references.",
      "Verification/waiver history.",
      "Account-link record.",
      "Role activation record.",
      "Probation/review date where applicable."
    ],
    "source": "KNS approved policy PEO-P03, revision 2; master snapshot 3 December 2026. Adapt local terms before school approval."
  },
  "PEO-P04": {
    "purpose": "Ensure staff availability exceptions are visible early enough for the school to protect continuity without rebuilding transactional attendance or exposing unnecessary private information.",
    "scope": "All active deployed KNS staff, facilitators and leaders whose temporary unavailability may affect school operations.",
    "principles": [
      "Attendance transactions and payroll attendance calculations belong in the designated school/HR system.",
      "KHP-OS governs the exceptions that require approval, coverage, escalation or return confirmation.",
      "Operational continuity matters, but staff privacy still applies.",
      "A covering colleague needs the time and scope of coverage, not the unavailable staff member's private reason.",
      "Leave rights, statutory entitlements and contractual terms are not invented by KHP-OS and must be applied according to the governing appointment terms and applicable requirements."
    ],
    "policyStatements": [
      "Protect teaching time and maintain predictable planning, collaboration and recovery rhythms.",
      "Record attendance on expected working days, including days without lessons; school reporting time, grace and absence escalation are separately configured.",
      "Use authorised leave, coverage and early departure records; do not penalise staff for days they are not scheduled to work.",
      "Planned leave should be requested early enough for the appropriate reporting leader to decide and arrange continuity.",
      "Unplanned absence, late arrival, early departure or other availability exceptions should be recorded promptly when they affect execution.",
      "Where coverage is required, the case remains visibly unresolved until an appropriate covering staff member accepts the assignment and the reporting leader confirms the plan is sufficient.",
      "The unavailable staff member or authorised leader confirms return; the reporting leader closes the case after continuity/handback is complete.",
      "No diagnosis, medical detail or unnecessary sensitive reason is required in the standard availability record."
    ],
    "rolesResponsibilities": [
      "Staff: report/request their own availability exceptions accurately and confirm return.",
      "Direct/reporting leaders: decide planned leave within authority, determine whether coverage is required, arrange coverage and close returned cases.",
      "Covering staff: accept or decline assigned coverage promptly and record handback/completion.",
      "School Guardian: owns whole-school availability continuity and cross-functional exceptions.",
      "Vision Custodian: handles reserved institutional exceptions and records own planned unavailability without routing routine approval to self."
    ],
    "rules": [
      "Use current school-approved reporting times, grace periods, escalation thresholds and leave terms rather than former handbook values.",
      "Do not duplicate daily clock-in/attendance records inside KHP-OS.",
      "Do not store diagnoses, medical certificates, family details or other unnecessary sensitive information in the standard availability note.",
      "A staff member cannot approve their own leave.",
      "A staff member cannot cover their own unavailable assignment.",
      "Coverage cannot be marked sufficient until at least one assigned colleague has accepted an appropriate coverage assignment.",
      "Overlapping open availability cases for the same staff member are rejected to prevent contradictory operational state."
    ],
    "exceptions": [
      "The Vision Custodian may record their own planned institutional unavailability without self-approval; continuity/coverage remains visible and auditable.",
      "Emergency operational action may precede ordinary planning where delay would disrupt learner safety or school continuity; the exception and resulting coverage must still be recorded."
    ],
    "escalation": [
      "Pending leave outside the reporting leader's authority → next authorised leadership level.",
      "Coverage gap threatening learning/safety/critical operations → School Guardian and, if material, Issue Engine escalation.",
      "Repeated attendance/availability pattern requiring performance intervention → People performance process, not repeated informal reminders.",
      "Any safeguarding concern discovered through an absence report → restricted safeguarding process."
    ],
    "recordsEvidence": [
      "Availability/leave case record.",
      "Decision and approval history.",
      "Coverage assignments and acceptance/decline.",
      "Return confirmation.",
      "Closure history.",
      "External attendance/source reference where relevant."
    ],
    "source": "KNS approved policy PEO-P04, revision 2; master snapshot 3 December 2026. Adapt local terms before school approval."
  },
  "PEO-P05": {
    "purpose": "Create a continuous evidence-based performance and development system that helps KNS staff understand expectations, strengthen capability and correct meaningful gaps without reducing people to one score.",
    "scope": "All active deployed KNS staff and leaders participating in probation, check-in, term, annual or support reviews.",
    "principles": [
      "Accountability is ownership plus evidence, not blame.",
      "Performance judgment follows evidence and dialogue; it is not inferred automatically from one incident, one absence, one complaint or one examination result.",
      "A small number of meaningful role outcomes is more useful than a large volume of vanity metrics.",
      "O6 governed role KPIs may inform a review when they exist, but KHP-OS must never invent a KPI, threshold or score for the purpose of judging a staff member.",
      "Development follows the loop: observe → identify gap → train/support → practise → re-observe → verify improvement.",
      "Staff should be able to see the evidence used in their own performance review."
    ],
    "policyStatements": [
      "Evaluate competence and alignment; use observation, feedback, coaching, support, review and consequences where required.",
      "Skill gaps require coaching, modelling, practice and review; value conflicts require corrective accountability.",
      "Every formal performance review includes a staff self-reflection before the leader judgment is recorded.",
      "Leader judgment must cite at least one evidence item and use qualitative states only: On Track, Support Required or Improvement Required.",
      "Teacher performance is not judged only by learner examination scores; evidence may include planning, execution quality, learner progress, intervention, professional conduct, collaboration, role outcomes and verified development.",
      "Attendance/availability exceptions from O8 are operational evidence only and do not automatically become negative performance judgments.",
      "Development actions must identify an owner, due date and evidence of completion; completion is verified by the appropriate reporting leader.",
      "A Support Required or Improvement Required review remains open until at least one proportionate development response exists and every active development action linked to the review is verified or formally cancelled.",
      "Persistent or serious performance concerns may later enter the corrective/disciplinary process with due process, but O9 itself is not a disciplinary engine."
    ],
    "rolesResponsibilities": [
      "Staff: reflect honestly, contribute evidence and own agreed development commitments.",
      "Direct/reporting leaders: gather balanced evidence, discuss performance, distinguish capability gaps from conduct/refusal, create proportionate support and verify improvement.",
      "School Guardian: owns whole-school performance rhythm and systemic capability response.",
      "Vision Custodian: reviews institutional patterns and reserved senior-role matters rather than becoming routine reviewer for every staff member."
    ],
    "rules": [
      "No numerical staff rating, forced ranking or league table is created by O9.",
      "No leader may review their own performance record.",
      "A leader performance judgment cannot be recorded before staff self-reflection and at least one evidence item exist.",
      "KPI evidence must reference a governed O6 measurement that belongs to the reviewed role; role-level KPI context must not be misrepresented as an individual-only metric.",
      "Do not use safeguarding case detail, medical/private information or irrelevant personal information as ordinary performance evidence.",
      "A development action owner cannot verify their own completion."
    ],
    "exceptions": [
      "Where the Vision Custodian requires personal governance or review, an appropriate board/advisory/external accountability arrangement should be used rather than fake self-approval inside the school reporting hierarchy.",
      "Urgent capability support may begin before a scheduled review; it should still be documented through an appropriate support review when formal follow-up is required."
    ],
    "escalation": [
      "Support Required → direct leader owns coaching/support and review date.",
      "Improvement Required → structured improvement/development action with closer review; persistent non-improvement may trigger PEO-012/PEO-013 according to policy and due process.",
      "Systemic repeated gaps across multiple staff → School Guardian treats as process/training/system problem, not individual nagging.",
      "Safeguarding, fraud or serious misconduct concerns leave O9 and follow the specialised process immediately."
    ],
    "recordsEvidence": [
      "Performance review record and self-reflection.",
      "Evidence items visible to staff and reviewer.",
      "Relevant governed O6 KPI measurement references where used.",
      "Development actions, ownership, due dates and completion evidence.",
      "Leader review summary, strengths and growth areas.",
      "Review and development audit history."
    ],
    "source": "KNS approved policy PEO-P05, revision 2; master snapshot 3 December 2026. Adapt local terms before school approval."
  },
  "PEO-P06": {
    "purpose": "Recognise conduct KNS wants repeated and handle accountability, staff grievances and formal discipline through evidence, proportionality, fair opportunity to respond and the actual reporting hierarchy.",
    "scope": "All active deployed KNS staff and leaders. Sensitive safeguarding, fraud, criminal reporting, health, whistleblowing or other specialised matters continue through their appropriate restricted processes.",
    "principles": [
      "Recognition and correction serve different purposes and must not be mixed into one score.",
      "Capability gap is not misconduct: where a person does not yet know how, O9 coaching/development remains the first route.",
      "Conduct/accountability concerns are stated specifically against a known policy, standard, commitment or expectation.",
      "No adverse conduct decision is made before the staff member has been told the specific concern/allegation and given a genuine opportunity to respond.",
      "A grievance is a request for institutional review, not proof that the person complained about committed misconduct.",
      "No fixed three-strikes algorithm substitutes for evidence, context, proportionality, contract/policy terms or competent judgment.",
      "O4 issues, O8 availability patterns and O9 performance evidence may inform review but never create automatic disciplinary sanctions.",
      "People should not decide cases in which they are the subject; a matter involving the highest internal authority must use independent external governance."
    ],
    "policyStatements": [
      "Clear expectation → observation and evidence → feedback and coaching → support and time → review of change → consequence if required.",
      "Teaching corrective pathway: Level 0 Support; Level 1 Coaching Notice; Level 2 Corrective Coaching Plan; Level 3 Formal Warning; Level 4 Exit.",
      "Leaders recognise specific contribution with evidence rather than popularity or vague praise.",
      "Informal corrective accountability may address known conduct/accountability expectations after the staff member has had an opportunity to respond.",
      "Formal disciplinary cases require a clearly stated allegation, applicable standard, response opportunity, evidence and any hearing step required by the applicable contract/policy before a reasoned decision.",
      "Where a grievance names another staff member, that person is not exposed to the complaint as a concluded fact; the competent manager decides when a formal response is required.",
      "A grievance finding does not itself impose discipline; substantiated conduct concerns move to a separate formal disciplinary case with a new notice/response trail.",
      "Outcome acknowledgement records receipt, not agreement.",
      "KHP-OS may record warnings, corrective commitments and a recommendation for separation review; it does not directly terminate employment.",
      "Any recommendation that may lead to suspension affecting pay, dismissal, termination or another high-severity employment consequence requires the applicable contract/legal/authority review outside O10 before execution.",
      "Recognition, corrective cases and formal cases remain auditable and cannot be silently deleted."
    ],
    "rolesResponsibilities": [
      "Direct reporting leader: may recognise staff and open/handle proportionate corrective concerns within their reporting line.",
      "School Guardian: owns whole-school staff accountability, grievance management and formal discipline except cases where the Guardian is the subject.",
      "Vision Custodian: handles material/senior internal cases where competent and is final internal strategic authority, but cannot adjudicate a case about themself.",
      "Staff member subject to a concern: receives the specific concern/allegation, can respond and submit evidence before decision.",
      "Staff member raising grievance: states facts/evidence and desired resolution honestly; may withdraw before final resolution.",
      "Case manager: protects confidentiality, separates allegation from finding, records evidence, follows the configured response/hearing process and gives a reasoned outcome.",
      "Qualified legal/HR/contract reviewer: consulted for high-severity employment consequences or where contract/statutory interpretation is required."
    ],
    "rules": [
      "Document evidence and allow appropriate response; do not use anger, humiliation or scapegoating.",
      "Formal sanctions and exit follow proper authority, contractual terms and applicable law.",
      "Never classify a capability/training gap as misconduct merely because performance is below expectation.",
      "Never decide a corrective/formal case before response is submitted or the recorded response deadline has passed and non-response is documented.",
      "Never use hidden numerical disciplinary scores or automatic sanctions.",
      "Never let a case manager be the staff subject of the case they decide.",
      "Never expose grievance/case information beyond the reporting party, subject when formally notified, competent case manager and other authorised need-to-know participants.",
      "Never use the grievance decision itself as a shortcut to punish a named subject; open a separate disciplinary case where formal conduct action is justified.",
      "Never execute employment separation directly from O10.",
      "Where a formal process or employment contract requires a hearing/panel step, record that step before decision."
    ],
    "exceptions": [
      "A minor, isolated accountability deviation may remain in PEO-012 where formal discipline would be disproportionate.",
      "Recognition may be withdrawn only where its factual basis was materially wrong or the record was created in error; withdrawal does not rewrite the original audit history.",
      "Outcome acknowledgement confirms receipt and never means forced agreement.",
      "Where the highest internal authority is the subject, the case remains routed to independent external governance rather than being internally self-decided."
    ],
    "escalation": [
      "Immediate safety/safeguarding concern → restricted Safeguarding/Welfare process rather than ordinary O10 case handling.",
      "Suspected fraud/financial impropriety → Finance/Fraud exception route plus competent governance/legal review.",
      "Potential criminal conduct may require external authority/legal handling; O10 does not determine criminal guilt.",
      "Case involving Vision Custodian as subject → independent external governance; no internal self-decision.",
      "Contract/statutory entitlement uncertainty or proposed high-severity employment consequence → qualified legal/HR/contract review before execution.",
      "A staff member declining to acknowledge an outcome does not erase delivery; record delivery and the absence of acknowledgement rather than fabricating consent."
    ],
    "recordsEvidence": [
      "Recognition record and specific evidence.",
      "Corrective/formal case reference and stated standard/allegation.",
      "Response request, deadline and staff response/non-response record.",
      "Case evidence and hearing record where required.",
      "Corrective commitment and independent verification.",
      "Grievance evidence and reasoned resolution.",
      "Decision/outcome record and delivery/acknowledgement trail.",
      "Contract/legal/authority review reference for separation recommendation or other high-severity action where required.",
      "Audit history."
    ],
    "source": "KNS approved policy PEO-P06, revision 2; master snapshot 3 December 2026. Adapt local terms before school approval."
  },
  "PEO-P07": {
    "purpose": "Build a leadership pipeline, move capable people into greater responsibility without abandoning their previous work, and ensure every staff exit transfers responsibility, knowledge, records and controlled access cleanly.",
    "scope": "All active deployed KNS staff, succession planning, promotion into KNS operating roles, resignation/retirement notices, contract completion and other institutionally authorised exits. Contract, payroll, statutory entitlement and company-governance determinations remain outside the authority of this workflow.",
    "principles": [
      "Succession is institutional risk management and staff development, not a promise or entitlement to promotion.",
      "Promotion is an evidence-based human decision about readiness for a defined role; tenure, popularity, one exam result, one KPI or one numerical score cannot promote a person automatically.",
      "A staff member must knowingly accept a proposed promotion before it is internally approved or executed.",
      "Every promotion has two responsibilities: prepare the person for the new role and prevent the old role from becoming ownerless.",
      "The active target Role Charter and reporting line define the job being accepted; title alone does not.",
      "Exit is a responsibility-transfer process, not just removal from payroll or a goodbye message.",
      "Notice periods, final pay, benefits, redundancy entitlement, payment in lieu and the legal validity of a termination come from the applicable contract/law/qualified review, not from KHP-OS calculations.",
      "Organisation access closes at the governed exit execution point; the underlying user account is not deleted by O11.",
      "Vision Custodian appointment, succession or exit is a company-governance matter and cannot be internally executed by the school workflow."
    ],
    "policyStatements": [
      "Develop internal leaders intentionally; readiness requires judgement, steadiness, HQLS fluency, coaching ability and consistent alignment.",
      "Document handover and preserve institutional memory; dependency on a few personalities is structural risk.",
      "Succession candidates may be tracked as Exploring, Developing, Ready With Support, Ready Now or Not Ready; readiness must be explained with evidence and development priorities.",
      "Standard promotion follows the actual reporting path to a higher role. Cross-functional movement is a deployment/reassignment decision and must not be disguised as promotion.",
      "A School Guardian promotion is reserved to the Vision Custodian. A Vision Custodian appointment may be tracked for succession risk but requires external/company governance for appointment.",
      "Promotion requires staff acceptance, at least one specific readiness evidence item, an active target Role Charter, a valid target supervisor and a named continuity recipient for the previous responsibility.",
      "Promotion does not execute before the approved effective date or while mandatory handover/readiness requirements remain unverified/unwaived.",
      "O9 performance/development and O10 recognition/accountability may supply evidence, but neither automatically promotes or removes a person.",
      "Staff may submit their own resignation or retirement notice into O11. Recording the notice is not an app-generated ruling on legal validity, notice adequacy or whether withdrawal must be accepted.",
      "Institution-led exits require the applicable contract/agreement/authority reference. Dismissal exit requires a formal O10 separation-review outcome for the same staff member plus the applicable authority/legal review reference.",
      "Exit clearance covers responsibility handover, institutional records, assets/property, Finance/Admin clearance reference, knowledge capture, controlled documents and access closure.",
      "Final exit execution ends active KNS operating-role assignments and the organisation membership only after mandatory pre-exit clearance is verified/waived and the recorded last day has arrived.",
      "Any cancelled acknowledged exit requires a documented authority/agreement reference; the audit history remains intact."
    ],
    "rolesResponsibilities": [
      "Vision Custodian: sponsors leadership pipeline, approves School Guardian progression, receives strategic succession risk, and escalates Vision Custodian succession/exit to company governance.",
      "School Guardian: owns succession bench for campus roles, promotion readiness/approval below School Guardian, exit continuity, clearance and replacement visibility.",
      "Inspectors and Sectional Promoters: provide role-readiness evidence, handover context and continuity support through their reporting line; they do not unilaterally promote staff.",
      "Staff member: responds to promotion proposals, completes agreed transition requirements, submits valid evidence, and provides accurate exit/handover information when leaving.",
      "Finance/Admin: provides the external clearance/reference for financial and administrative obligations; KHP-OS does not calculate amounts.",
      "Receiving/continuity owner: receives responsibilities, records, risks and context and confirms the handover through the governed evidence trail.",
      "Qualified legal/HR/company governance: determines contract/statutory/high-severity or Vision Custodian matters that exceed the school workflow."
    ],
    "rules": [
      "Do not promise promotion merely because a staff member appears on a succession bench.",
      "Do not promote a staff member without their recorded acceptance.",
      "Do not promote from a fake KPI, hidden score, popularity vote or founder preference without specific role-readiness evidence.",
      "Do not execute promotion if the target role lacks an active Role Charter or reporting-line owner.",
      "Do not execute promotion until the former responsibility has a named continuity recipient and mandatory transition work is verified/waived.",
      "Do not use O11 to calculate notice periods, final pay, benefits, pension, redundancy or statutory entitlements.",
      "Do not mark a resignation as rejected merely because management dislikes the timing; record the notice and route contract/legal questions appropriately.",
      "Do not execute dismissal exit without the formal O10 separation-review trail and required authority/legal reference.",
      "Do not delete an auth user account as an exit shortcut.",
      "Do not allow Vision Custodian appointment or exit to be self-approved through internal O11."
    ],
    "exceptions": [
      "Emergency safeguarding/security action may require immediate access suspension through the appropriate safeguarding/security/admin route before ordinary exit clearance finishes; the later employment/exit record must still be reconciled correctly.",
      "A transition requirement may be formally waived only by competent People authority with a documented reason; system access closure at exit is not manually waivable because it is executed by the finalisation control.",
      "A staff-submitted exit request may be withdrawn before institutional clearance begins; after acknowledgement, cancellation requires documented authority/agreement rather than an informal delete.",
      "A succession plan may be withdrawn or archived without adverse employment meaning; it records planning status, not a right or disciplinary conclusion."
    ],
    "escalation": [
      "Promotion to School Guardian → Vision Custodian.",
      "Promotion/appointment to Vision Custodian → external/company governance.",
      "Unresolved continuity or handover gap → School Guardian; strategic leadership vacancy → Vision Custodian.",
      "Contract, notice, final-pay, redundancy, dismissal or entitlement uncertainty → qualified HR/legal/Finance/Admin review as applicable.",
      "Urgent security/safeguarding access risk → designated security/safeguarding/platform-admin route immediately; do not wait for normal exit workflow.",
      "Repeated inability to produce successors for critical roles → Institutional Performance/strategic review because this is a system risk, not only a staffing issue."
    ],
    "recordsEvidence": [
      "Succession plan, readiness state, evidence and development priorities.",
      "Promotion case, staff acceptance, approval, target Role Charter/reporting-line evidence, continuity recipient and transition requirements.",
      "Historical old/new role assignments and reporting-line audit trail.",
      "Exit notice/agreement/contract/authority reference and recorded last day.",
      "Handover, records, asset, Finance/Admin, knowledge and document-control clearance evidence.",
      "System-generated access/assignment closure evidence.",
      "Cancellation/withdrawal reasons and references where applicable.",
      "Staff transition events and audit history."
    ],
    "source": "KNS approved policy PEO-P07, revision 2; master snapshot 3 December 2026. Adapt local terms before school approval."
  },
  "SAF-P01": {
    "purpose": "Protect children from abuse, violence, bullying, harassment and dignity violations.\n\nTo establish the school-wide rules and responsibilities for child safeguarding & protection so that the school can protect every learner from harm and ensure concerns are acted on quickly, lawfully and confidentially.",
    "scope": "This policy applies to learners, staff, volunteers, visitors, contractors, digital activity, off-site activity, arrival/dismissal, emergencies and safeguarding records. It governs every school activity materially connected to child safeguarding & protection.",
    "principles": [
      "Safety and dignity override routine.",
      "Dignity remains protected during investigation.",
      "The learner's immediate safety is the first priority.",
      "Listen, record facts and avoid investigative questioning by unauthorised staff.",
      "Concerns are shared only with people who need the information to protect the learner.",
      "A concern is never ignored because evidence is incomplete or an allegation is uncomfortable.",
      "Safeguarding decisions and referrals are documented and independently reviewable."
    ],
    "policyStatements": [
      "Adults must not humiliate, intimidate, exploit, harass or abuse students.",
      "Learners may report danger, unsafe secrets, bullying or adult misconduct to a trusted adult or another authorised leader.",
      "Serious violence, abuse, bullying or harassment requires immediate protective action and leadership escalation.",
      "The school will manage child safeguarding & protection through a documented, accountable and evidence-based control.",
      "The school maintains designated safeguarding leadership and a deputy pathway.",
      "Any staff member may report a safeguarding concern without needing managerial permission.",
      "The person receiving a disclosure records the learner's words and immediate protective action accurately.",
      "Allegations involving staff or designated persons are routed away from the implicated person.",
      "External referral and authority cooperation are used when law, risk or professional judgement requires them.",
      "This is a critical control: material exceptions require School Custodian oversight."
    ],
    "rolesResponsibilities": [
      "Safeguarding Lead: owns implementation of this policy, monitors compliance and initiates review when conditions change.",
      "Designated safeguarding lead: receives concerns, triages risk, coordinates protection/referral and maintains restricted records.",
      "Deputy safeguarding lead: provides independent cover and acts when the lead is unavailable or implicated.",
      "School Guardian/Custodian: ensures the safeguarding system exists without overriding protected case confidentiality.",
      "All staff: protect, listen, record and report; they do not conduct unauthorised investigations."
    ],
    "rules": [
      "Do not delay immediate protection to complete ordinary reporting steps.",
      "Do not join, film for entertainment or crowd dangerous incidents; seek adult help.",
      "Use the school's protected safeguarding pathway; do not route a concern through an implicated person.",
      "Actions under child safeguarding & protection must follow this approved policy and the governing KHP-OS process rather than informal custom.",
      "Immediate danger requires direct protective action and emergency response before routine administration.",
      "A safeguarding concern must never be handled only through ordinary chat, informal notes or personal devices.",
      "The reporter must not promise secrecy to a learner.",
      "Case content is restricted to designated authorised personnel.",
      "Closure requires documented follow-up and an appropriate independent review."
    ],
    "exceptions": [
      "No operational convenience, seniority or relationship creates an exception to safeguarding duties."
    ],
    "escalation": [
      "Seek immediate help from a trusted adult or School Guardian; use the designated safeguarding route and required external referral.",
      "Immediate danger, serious harm, missing learners, staff allegations and required external referrals are escalated without delay.",
      "If a designated safeguarding person is implicated, route the matter to the other designated person and the appropriate external/independent authority path."
    ],
    "recordsEvidence": [
      "Records directly demonstrating compliance with child safeguarding & protection.",
      "Restricted concern records and receipt references.",
      "Protection, triage, referral and follow-up records.",
      "Designation and safeguarding-training evidence.",
      "Incident, collection, visit or emergency records where relevant.",
      "Closure and independent review evidence."
    ],
    "source": "KNS approved policy SAF-P01, revision 2; master snapshot 3 December 2026. Adapt local terms before school approval."
  },
  "SAF-P02": {
    "purpose": "Protect learner dignity and professional adult–student boundaries.\n\nTo establish the school-wide rules and responsibilities for staff–student professional boundaries so that the school can protect every learner from harm and ensure concerns are acted on quickly, lawfully and confidentially.",
    "scope": "This policy applies to learners, staff, volunteers, visitors, contractors, digital activity, off-site activity, arrival/dismissal, emergencies and safeguarding records. It governs every school activity materially connected to staff–student professional boundaries.",
    "principles": [
      "The learner's immediate safety is the first priority.",
      "Listen, record facts and avoid investigative questioning by unauthorised staff.",
      "Concerns are shared only with people who need the information to protect the learner.",
      "A concern is never ignored because evidence is incomplete or an allegation is uncomfortable.",
      "Safeguarding decisions and referrals are documented and independently reviewable."
    ],
    "policyStatements": [
      "Adult authority is stewardship, not ownership; correction is calm, respectful and responsibility-based.",
      "Adults must not humiliate, intimidate, exploit, harass or abuse learners.",
      "Learners can raise concerns about an adult with another trusted adult or leadership.",
      "The school will manage staff–student professional boundaries through a documented, accountable and evidence-based control.",
      "The school maintains designated safeguarding leadership and a deputy pathway.",
      "Any staff member may report a safeguarding concern without needing managerial permission.",
      "The person receiving a disclosure records the learner's words and immediate protective action accurately.",
      "Allegations involving staff or designated persons are routed away from the implicated person.",
      "External referral and authority cooperation are used when law, risk or professional judgement requires them.",
      "This is a critical control: material exceptions require School Custodian oversight."
    ],
    "rolesResponsibilities": [
      "Safeguarding Lead: owns implementation of this policy, monitors compliance and initiates review when conditions change.",
      "Designated safeguarding lead: receives concerns, triages risk, coordinates protection/referral and maintains restricted records.",
      "Deputy safeguarding lead: provides independent cover and acts when the lead is unavailable or implicated.",
      "School Guardian/Custodian: ensures the safeguarding system exists without overriding protected case confidentiality.",
      "All staff: protect, listen, record and report; they do not conduct unauthorised investigations."
    ],
    "rules": [
      "No public humiliation, emotional punishment, collective punishment or retaliation for reporting concerns.",
      "Actions under staff–student professional boundaries must follow this approved policy and the governing KHP-OS process rather than informal custom.",
      "Immediate danger requires direct protective action and emergency response before routine administration.",
      "A safeguarding concern must never be handled only through ordinary chat, informal notes or personal devices.",
      "The reporter must not promise secrecy to a learner.",
      "Case content is restricted to designated authorised personnel.",
      "Closure requires documented follow-up and an appropriate independent review."
    ],
    "exceptions": [
      "No operational convenience, seniority or relationship creates an exception to safeguarding duties."
    ],
    "escalation": [
      "Immediate danger, serious harm, missing learners, staff allegations and required external referrals are escalated without delay.",
      "If a designated safeguarding person is implicated, route the matter to the other designated person and the appropriate external/independent authority path."
    ],
    "recordsEvidence": [
      "Records directly demonstrating compliance with staff–student professional boundaries.",
      "Restricted concern records and receipt references.",
      "Protection, triage, referral and follow-up records.",
      "Designation and safeguarding-training evidence.",
      "Incident, collection, visit or emergency records where relevant.",
      "Closure and independent review evidence."
    ],
    "source": "KNS approved policy SAF-P02, revision 2; master snapshot 3 December 2026. Adapt local terms before school approval."
  },
  "SAF-P03": {
    "purpose": "Protect health, wellbeing and safety during the school day and emergencies.\n\nTo establish the school-wide rules and responsibilities for student welfare, health & emergency so that the school can protect every learner from harm and ensure concerns are acted on quickly, lawfully and confidentially.",
    "scope": "This policy applies to learners, staff, volunteers, visitors, contractors, digital activity, off-site activity, arrival/dismissal, emergencies and safeguarding records. It governs every school activity materially connected to student welfare, health & emergency.",
    "principles": [
      "The learner's immediate safety is the first priority.",
      "Listen, record facts and avoid investigative questioning by unauthorised staff.",
      "Concerns are shared only with people who need the information to protect the learner.",
      "A concern is never ignored because evidence is incomplete or an allegation is uncomfortable.",
      "Safeguarding decisions and referrals are documented and independently reviewable."
    ],
    "policyStatements": [
      "Learners report injury, illness, danger or unsafe situations promptly.",
      "Leadership is calm, visible and decisive in crisis; communications are factual and acknowledge unknowns.",
      "Protect dignity and safety even during serious incidents.",
      "The school will manage student welfare, health & emergency through a documented, accountable and evidence-based control.",
      "The school maintains designated safeguarding leadership and a deputy pathway.",
      "Any staff member may report a safeguarding concern without needing managerial permission.",
      "The person receiving a disclosure records the learner's words and immediate protective action accurately.",
      "Allegations involving staff or designated persons are routed away from the implicated person.",
      "External referral and authority cooperation are used when law, risk or professional judgement requires them.",
      "This is a critical control: material exceptions require School Custodian oversight."
    ],
    "rolesResponsibilities": [
      "School Guardian: owns implementation of this policy, monitors compliance and initiates review when conditions change.",
      "Designated safeguarding lead: receives concerns, triages risk, coordinates protection/referral and maintains restricted records.",
      "Deputy safeguarding lead: provides independent cover and acts when the lead is unavailable or implicated.",
      "School Guardian/Custodian: ensures the safeguarding system exists without overriding protected case confidentiality.",
      "All staff: protect, listen, record and report; they do not conduct unauthorised investigations."
    ],
    "rules": [
      "Actions under student welfare, health & emergency must follow this approved policy and the governing KHP-OS process rather than informal custom.",
      "Immediate danger requires direct protective action and emergency response before routine administration.",
      "A safeguarding concern must never be handled only through ordinary chat, informal notes or personal devices.",
      "The reporter must not promise secrecy to a learner.",
      "Case content is restricted to designated authorised personnel.",
      "Closure requires documented follow-up and an appropriate independent review."
    ],
    "exceptions": [
      "No operational convenience, seniority or relationship creates an exception to safeguarding duties."
    ],
    "escalation": [
      "Immediate danger, serious harm, missing learners, staff allegations and required external referrals are escalated without delay.",
      "If a designated safeguarding person is implicated, route the matter to the other designated person and the appropriate external/independent authority path."
    ],
    "recordsEvidence": [
      "Records directly demonstrating compliance with student welfare, health & emergency.",
      "Restricted concern records and receipt references.",
      "Protection, triage, referral and follow-up records.",
      "Designation and safeguarding-training evidence.",
      "Incident, collection, visit or emergency records where relevant.",
      "Closure and independent review evidence."
    ],
    "source": "KNS approved policy SAF-P03, revision 2; master snapshot 3 December 2026. Adapt local terms before school approval."
  },
  "SAF-P04": {
    "purpose": "Ensure digital tools, devices, internet and AI strengthen thinking without compromising learner safety, attention or ownership.\n\nTo establish the school-wide rules and responsibilities for digital safeguarding & responsible technology so that the school can protect every learner from harm and ensure concerns are acted on quickly, lawfully and confidentially.",
    "scope": "This policy applies to learners, staff, volunteers, visitors, contractors, digital activity, off-site activity, arrival/dismissal, emergencies and safeguarding records. It governs every school activity materially connected to digital safeguarding & responsible technology.",
    "principles": [
      "Technology should strengthen thinking, not replace it.",
      "The learner's immediate safety is the first priority.",
      "Listen, record facts and avoid investigative questioning by unauthorised staff.",
      "Concerns are shared only with people who need the information to protect the learner.",
      "A concern is never ignored because evidence is incomplete or an allegation is uncomfortable.",
      "Safeguarding decisions and referrals are documented and independently reviewable."
    ],
    "policyStatements": [
      "Use AI for explanations after attempting, testing ideas, improving drafts or exploring alternatives when allowed.",
      "State sources or assistance where required; check and understand information.",
      "Phones, internet, social media and AI use follow the latest approved school or task instruction.",
      "The school will manage digital safeguarding & responsible technology through a documented, accountable and evidence-based control.",
      "The school maintains designated safeguarding leadership and a deputy pathway.",
      "Any staff member may report a safeguarding concern without needing managerial permission.",
      "The person receiving a disclosure records the learner's words and immediate protective action accurately.",
      "Allegations involving staff or designated persons are routed away from the implicated person.",
      "External referral and authority cooperation are used when law, risk or professional judgement requires them.",
      "This is a critical control: material exceptions require School Custodian oversight."
    ],
    "rolesResponsibilities": [
      "Safeguarding Lead: owns implementation of this policy, monitors compliance and initiates review when conditions change.",
      "Designated safeguarding lead: receives concerns, triages risk, coordinates protection/referral and maintains restricted records.",
      "Deputy safeguarding lead: provides independent cover and acts when the lead is unavailable or implicated.",
      "School Guardian/Custodian: ensures the safeguarding system exists without overriding protected case confidentiality.",
      "All staff: protect, listen, record and report; they do not conduct unauthorised investigations."
    ],
    "rules": [
      "Do not use devices to disrupt learning, evade the task or copy answers without understanding.",
      "Do not submit unauthorised AI output as independent work or hide copied assistance.",
      "Specific phone collection, sanctions or access restrictions require the current approved device notice; no inherited rule is automatically active.",
      "Actions under digital safeguarding & responsible technology must follow this approved policy and the governing KHP-OS process rather than informal custom.",
      "Immediate danger requires direct protective action and emergency response before routine administration.",
      "A safeguarding concern must never be handled only through ordinary chat, informal notes or personal devices.",
      "The reporter must not promise secrecy to a learner.",
      "Case content is restricted to designated authorised personnel.",
      "Closure requires documented follow-up and an appropriate independent review."
    ],
    "exceptions": [
      "No operational convenience, seniority or relationship creates an exception to safeguarding duties."
    ],
    "escalation": [
      "Immediate danger, serious harm, missing learners, staff allegations and required external referrals are escalated without delay.",
      "If a designated safeguarding person is implicated, route the matter to the other designated person and the appropriate external/independent authority path."
    ],
    "recordsEvidence": [
      "Records directly demonstrating compliance with digital safeguarding & responsible technology.",
      "Restricted concern records and receipt references.",
      "Protection, triage, referral and follow-up records.",
      "Designation and safeguarding-training evidence.",
      "Incident, collection, visit or emergency records where relevant.",
      "Closure and independent review evidence."
    ],
    "source": "KNS approved policy SAF-P04, revision 2; master snapshot 3 December 2026. Adapt local terms before school approval."
  },
  "SAF-P05": {
    "purpose": "Ensure safe learner arrival, attendance, supervised movement, collection and exit.\n\nTo establish the school-wide rules and responsibilities for arrival, dismissal, collection & student movement so that the school can protect every learner from harm and ensure concerns are acted on quickly, lawfully and confidentially.",
    "scope": "This policy applies to learners, staff, volunteers, visitors, contractors, digital activity, off-site activity, arrival/dismissal, emergencies and safeguarding records. It governs every school activity materially connected to arrival, dismissal, collection & student movement.",
    "principles": [
      "The learner's immediate safety is the first priority.",
      "Listen, record facts and avoid investigative questioning by unauthorised staff.",
      "Concerns are shared only with people who need the information to protect the learner.",
      "A concern is never ignored because evidence is incomplete or an allegation is uncomfortable.",
      "Safeguarding decisions and referrals are documented and independently reviewable."
    ],
    "policyStatements": [
      "Arrival is recorded; learners prepare uniform, materials and learning space before protected instruction.",
      "Follow the current timetable, dress and movement instructions; breaks are supervised and return-to-learning readiness matters.",
      "Attendance uses morning class-teacher confirmation, afternoon checkout confirmation and an early departure record where implemented.",
      "School absence is communicated to the family through the approved same-day process.",
      "The school will manage arrival, dismissal, collection & student movement through a documented, accountable and evidence-based control.",
      "The school maintains designated safeguarding leadership and a deputy pathway.",
      "Any staff member may report a safeguarding concern without needing managerial permission.",
      "The person receiving a disclosure records the learner's words and immediate protective action accurately.",
      "Allegations involving staff or designated persons are routed away from the implicated person.",
      "External referral and authority cooperation are used when law, risk or professional judgement requires them.",
      "This is a critical control: material exceptions require School Custodian oversight."
    ],
    "rolesResponsibilities": [
      "School Guardian: owns implementation of this policy, monitors compliance and initiates review when conditions change.",
      "Designated safeguarding lead: receives concerns, triages risk, coordinates protection/referral and maintains restricted records.",
      "Deputy safeguarding lead: provides independent cover and acts when the lead is unavailable or implicated.",
      "School Guardian/Custodian: ensures the safeguarding system exists without overriding protected case confidentiality.",
      "All staff: protect, listen, record and report; they do not conduct unauthorised investigations."
    ],
    "rules": [
      "Be present and punctual according to the current timetable, bring required materials and follow approved collection and exit instructions.",
      "Do not leave school without authorised movement or collection arrangements.",
      "Safety and accountability continue until exit or handover is complete.",
      "Actions under arrival, dismissal, collection & student movement must follow this approved policy and the governing KHP-OS process rather than informal custom.",
      "Immediate danger requires direct protective action and emergency response before routine administration.",
      "A safeguarding concern must never be handled only through ordinary chat, informal notes or personal devices.",
      "The reporter must not promise secrecy to a learner.",
      "Case content is restricted to designated authorised personnel.",
      "Closure requires documented follow-up and an appropriate independent review."
    ],
    "exceptions": [
      "No operational convenience, seniority or relationship creates an exception to safeguarding duties."
    ],
    "escalation": [
      "Immediate danger, serious harm, missing learners, staff allegations and required external referrals are escalated without delay.",
      "If a designated safeguarding person is implicated, route the matter to the other designated person and the appropriate external/independent authority path."
    ],
    "recordsEvidence": [
      "Records directly demonstrating compliance with arrival, dismissal, collection & student movement.",
      "Restricted concern records and receipt references.",
      "Protection, triage, referral and follow-up records.",
      "Designation and safeguarding-training evidence.",
      "Incident, collection, visit or emergency records where relevant.",
      "Closure and independent review evidence."
    ],
    "source": "KNS approved policy SAF-P05, revision 2; master snapshot 3 December 2026. Adapt local terms before school approval."
  },
  "SAF-P06": {
    "purpose": "To establish the school-wide rules and responsibilities for educational visits & off-campus activities so that the school can protect every learner from harm and ensure concerns are acted on quickly, lawfully and confidentially.",
    "scope": "This policy applies to learners, staff, volunteers, visitors, contractors, digital activity, off-site activity, arrival/dismissal, emergencies and safeguarding records. It governs every school activity materially connected to educational visits & off-campus activities.",
    "principles": [
      "The learner's immediate safety is the first priority.",
      "Listen, record facts and avoid investigative questioning by unauthorised staff.",
      "Concerns are shared only with people who need the information to protect the learner.",
      "A concern is never ignored because evidence is incomplete or an allegation is uncomfortable.",
      "Safeguarding decisions and referrals are documented and independently reviewable."
    ],
    "policyStatements": [
      "The school will manage educational visits & off-campus activities through a documented, accountable and evidence-based control.",
      "The school maintains designated safeguarding leadership and a deputy pathway.",
      "Any staff member may report a safeguarding concern without needing managerial permission.",
      "The person receiving a disclosure records the learner's words and immediate protective action accurately.",
      "Allegations involving staff or designated persons are routed away from the implicated person.",
      "External referral and authority cooperation are used when law, risk or professional judgement requires them.",
      "This is a critical control: material exceptions require School Custodian oversight."
    ],
    "rolesResponsibilities": [
      "School Guardian: owns implementation of this policy, monitors compliance and initiates review when conditions change.",
      "Designated safeguarding lead: receives concerns, triages risk, coordinates protection/referral and maintains restricted records.",
      "Deputy safeguarding lead: provides independent cover and acts when the lead is unavailable or implicated.",
      "School Guardian/Custodian: ensures the safeguarding system exists without overriding protected case confidentiality.",
      "All staff: protect, listen, record and report; they do not conduct unauthorised investigations."
    ],
    "rules": [
      "Actions under educational visits & off-campus activities must follow this approved policy and the governing KHP-OS process rather than informal custom.",
      "Immediate danger requires direct protective action and emergency response before routine administration.",
      "A safeguarding concern must never be handled only through ordinary chat, informal notes or personal devices.",
      "The reporter must not promise secrecy to a learner.",
      "Case content is restricted to designated authorised personnel.",
      "Closure requires documented follow-up and an appropriate independent review."
    ],
    "exceptions": [
      "No operational convenience, seniority or relationship creates an exception to safeguarding duties."
    ],
    "escalation": [
      "Immediate danger, serious harm, missing learners, staff allegations and required external referrals are escalated without delay.",
      "If a designated safeguarding person is implicated, route the matter to the other designated person and the appropriate external/independent authority path."
    ],
    "recordsEvidence": [
      "Records directly demonstrating compliance with educational visits & off-campus activities.",
      "Restricted concern records and receipt references.",
      "Protection, triage, referral and follow-up records.",
      "Designation and safeguarding-training evidence.",
      "Incident, collection, visit or emergency records where relevant.",
      "Closure and independent review evidence."
    ],
    "source": "KNS approved policy SAF-P06, revision 1; master snapshot 3 December 2026. Adapt local terms before school approval."
  }
};
