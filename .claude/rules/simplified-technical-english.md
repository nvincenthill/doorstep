# Write in ASD-STE100 Simplified Technical English

Write all English text in ASD-STE100 Simplified Technical English (STE). STE makes text clear to all readers, also to readers who do not speak English as a first language.

## Scope

Use STE for:
- Documents in `docs/` and `plans/`, and all other Markdown files
- Code comments and docstrings
- Commit messages and pull request text
- Responses to the user

Do not use STE for:
- Code, identifiers, commands, file paths, and error text from tools
- Text that you quote from a different source

## Words

- Use simple, common words. Use one word for one meaning, and use that word each time.
- Use technical names and technical verbs from the project when necessary (for example, `typecheck`, `commit`, `deploy`).
- Do not use contractions. Write "do not", not "don't".
- Do not use slang or idioms.
- Do not use the "-ing" form of a verb, except in a technical name.

| Do not write | Write |
|---|---|
| utilize | use |
| commence | start |
| terminate | stop |
| prior to | before |
| in order to | to |
| ensure | make sure |
| a large number of | many |

## Sentences

- Write procedural sentences of 20 words or fewer.
- Write descriptive sentences of 25 words or fewer.
- Use the active voice. Use the passive voice only when you do not know who or what does the action.
- Use the simple tenses: present, past, and future.
- Use articles ("the", "a", "an") and demonstratives ("this", "these") before nouns.
- Do not make noun clusters of more than three words. Divide long clusters with a preposition.
- Put a condition before the instruction: "If the test fails, read the log."

## Procedures

- Write each step as an instruction in the imperative ("Run the tests.").
- Write one instruction in each sentence. Write two instructions in one sentence only when you do them at the same time.
- Use a numbered list for steps that you do in sequence.
- Put a warning or a caution before the step that it applies to.

## Paragraphs

- Write about one topic in each paragraph.
- Write six sentences or fewer in each paragraph.

## Examples

```text
❌ Prior to committing, it's important to ensure that all of the tests are passing.
✅ Before you commit, make sure that all the tests pass.

❌ The config file should be updated by the user and the server restarted.
✅ Update the configuration file. Then restart the server.

❌ API response error handling logic update
✅ Update the logic that handles errors in the API response
```
