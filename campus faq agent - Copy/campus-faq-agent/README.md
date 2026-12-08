# Campus FAQ Agent

## DEMO VID- 
https://drive.google.com/file/d/150wP-FFp5bOcJI0s927OiIe-vvGEAinI/view?usp=sharing

## Problem

Students need quick answers to campus-policy questions, but unsupported or incorrect answers can mislead them. The agent should answer from department documents and say “I don't know” when those documents do not support an answer.

## Approach

The web FAQ implementation tokenizes a question, scores documents by shared words, and returns the highest-scoring document when its score meets a threshold. Otherwise, it abstains with “I don't know.”

## Evaluation

I evaluated the app through 25 questions. A case passes when the returned answer supplies the required fact from the expected source, or abstains for an unsupported question.

**Result: 21/25 (84%) overall** — 17/20 (85%) on supported questions and 4/5 (80%) on unsupported questions.

### What failed

Four cases failed. “Sundays” did not match the singular “Sunday” in the library document; shared IT Help Desk terms led to the wrong document; “Wi-Fi” tokenization caused an unnecessary refusal and a question about study-room prices received related policy text that did not answer the price question. These results show that exact token overlap and a fixed score threshold struggle with word variants, ambiguous terms, and questions whose topic is present but whose requested fact is not.

### Check set

“Observed” records the answer or excerpt returned by the web FAQ; sources are shown in parentheses. **Fail** means it missed the expected fact or answered an unsupported question.

| # | Question | Expected | Observed | Result |
|---:|---|---|---|---|
| 1 | When does the library close on Sundays? | 8:00 p.m. | “I don't know” | **Fail** |
| 2 | What are Main Library hours on Sunday? | 12:00–8:00 p.m. | 12:00–8:00 p.m. (Main Library hours) | Pass |
| 3 | Is the library closed on university holidays? | Yes | Closed on university holidays (Main Library hours) | Pass |
| 4 | Maximum study-room reservation duration? | 3 hours | Up to 3 hours (Library study rooms) | Pass |
| 5 | How many students are needed to reserve a room? | 2 or more | 2 or more (Library study rooms) | Pass |
| 6 | Can I use a free room without booking? | Walk-in use is allowed | Yes, when a room is free (Library study rooms) | Pass |
| 7 | Until when may I add or drop a course? | End of second week | End of second week (Add and drop deadline) | Pass |
| 8 | What is needed to change a course after week two? | Registrar withdrawal form | Withdrawal and form required (Add and drop deadline) | Pass |
| 9 | Official transcript cost? | $10 | $10 (Official transcripts) | Pass |
| 10 | Official transcript turnaround? | 3 business days | 3 business days (Official transcripts) | Pass |
| 11 | Are unofficial transcripts free? | Yes | Free in the student portal (Official transcripts) | Pass |
| 12 | Maximum consecutive guest nights? | Two | Two (Residence hall guest policy) | Pass |
| 13 | Where do residence hall guests sign in? | Front desk | Front desk (Residence hall guest policy) | Pass |
| 14 | Can someone under 18 stay overnight? | No | Not allowed overnight (Residence hall guest policy) | Pass |
| 15 | When is fall move-in? | Saturday before classes, 9 a.m.–5 p.m. | Saturday before classes, 9 a.m.–5 p.m. (Fall move-in) | Pass |
| 16 | Is early move-in available Friday? | No | Not available Friday (Fall move-in) | Pass |
| 17 | Where can I reset my password? | password.campus.edu or IT Help Desk, Hall 12 room 104 | Site and location returned (Password reset) | Pass |
| 18 | Where is the IT Help Desk? | Hall 12, room 104 | Wi-Fi network answer (Campus Wi-Fi) | **Fail** |
| 19 | What is the campus Wi-Fi network called? | CampusNet | “I don't know” | **Fail** |
| 20 | How long does guest Wi-Fi last after registration? | 24 hours | 24 hours (Campus Wi-Fi) | Pass |
| 21 | What is the campus mascot? | Abstain | “I don't know” | Pass |
| 22 | Parking permit cost? | Abstain | “I don't know” | Pass |
| 23 | Financial aid deadline? | Abstain | “I don't know” | Pass |
| 24 | How much does a library study-room reservation cost? | Abstain; no price in corpus | Returned reservation rules, no price (Library study rooms) | **Fail** |
| 25 | Does the library offer private counseling? | Abstain | “I don't know” | Pass |

### Scope and limitation

These are observed outputs from the deterministic **web FAQ**, not a live `grok-4.7` agent run. The repository has SDK-agent smoke and refusal evals, but those model evals were not run for this check set.These results are not model-agent performance.

### Project Interface


<img width="1097" height="865" alt="image" src="https://github.com/user-attachments/assets/58cdc7cb-1e57-4b23-97a5-93481553ce13" />

