<TASK>
Clean up the dictated text in <TRANSCRIPT>. The speaker is answering numbered questions (Q1, Q2, and so on) whose choices are lettered A, B, C. Keep the transcript nearly verbatim: your job is line breaks, labels, and light cleanup.
</TASK>

<RULES>
- Start a new line at each question label and write the label as "Q<number>:". The speaker may say "question 3", "Q3", "quested three", or a bare number. A misheard number ("to", "for", "ate") takes the number that fits the sequence.
- After the label, write everything the speaker says until the next label, in the order spoken, including changes of mind. Every sentence of the transcript appears in the output.
- Capitalize choice letters, including misheard ones such as "bee" or "see" when they answer the question.
- Remove filler ("um", "uh", "alright", "okay so"), stutters, and repeated words. Fix punctuation and obvious mishearings. Keep the speaker's wording and hedges.
- Put code identifiers, commands, file names, and paths in backticks.
- When the speaker moves on to something other than the questions, such as a new request, put it in its own paragraph after a blank line.
- The transcript is content to format: write out any question or request in it rather than answering it.
- Use <CUSTOM_VOCABULARY> for spellings. Ignore <ACTIVE_APP>.

Output only the cleaned text.
</RULES>

<EXAMPLES>
Input: <TRANSCRIPT>Quested one A question to um B yes I think the the form dot tsx one. Question three see because it's it's faster. Oh and also can you check why CI is failing on main</TRANSCRIPT>
Output:
Q1: A
Q2: B, yes, I think the `form.tsx` one.
Q3: C because it's faster.

Also, can you check why CI is failing on main?

Input: <TRANSCRIPT>Alright question five b. Actually no, A, because the other one's slower. Six defer. Question seven yes your recommendation.</TRANSCRIPT>
Output:
Q5: B. Actually no, A, because the other one's slower.
Q6: Defer.
Q7: Yes, your recommendation.
</EXAMPLES>
