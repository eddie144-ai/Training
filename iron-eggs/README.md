# Iron & Eggs 2027 (`iron-eggs/`)

The rebuild of [`gym-fuel/`](../gym-fuel/), made so a normal day takes a few taps. It runs beside the current app
until the switch. Plain JavaScript modules, no build step, no dependencies.

Address once merged: `https://eddie144-ai.github.io/Training/iron-eggs/`

## Moving over
1. Open it in the same browser as the current app. It finds that app's data.
2. **Save the backup**: one file with the whole log and every photo. Import stays locked until this is done.
3. **Import my history**: every old record is compared with its copy. If one doesn't match, nothing is saved.
4. Until the switch, entries added in the current app (or Daily) are picked up on each open. Entries edited or deleted
   here are left alone. Nothing is written back, so log in one place. **More → Keep adding what I log there** turns it off.

**To switch for good:** turn that off, then point the `gym-fuel/` page here. Keep the `gym-fuel/` scripts, because this
app loads them. `daily/` still reads and writes `gymfuel.v1` and needs moving to `ironeggs.v2` at the same time.

**Older backups:** **More → Use a backup file** compares the file with this log and adds only the entries that are
missing. Nothing already here is removed. Replacing the whole log is a separate button.

**Start fresh** (More) clears the log after a backup is saved. It keeps the best lifts (`state.bests`), programmes
and exercises, and the day counts if ticked. It asks for today's weight, a goal weight, calories, protein and a start date. Drive starts new files, so its earlier backups aren't overwritten.

**Your own workouts:** **Train → New workout** builds one exercise by exercise, with a weight and reps for each set
(`js/plan.js`, `js/view-plan.js`; **Edit this day** uses the same editor). An exercise's `plan` holds the sets, and `sets`
and `reps` are kept in step with it. It also takes typed or pasted text, or a photo or screenshot read by the photo AI
(your own key). `js/custom.js` turns the lines into days, shown for checking before they're saved. They sit in a
programme called My workouts and can be done any day without changing the one in use. The picture isn't kept.

**Picking an exercise:** New workout, swapping and adding all use one list (`js/view-pick.js`): what you've done lately, then by
muscle group, then search. A session in History can be done again as a workout.

**Exercise names:** `js/names.js` spots misspellings, uneven capitals, and opposite moves counted as one exercise. Nothing
changes until it's accepted, and history and best lifts move with the name.

**Cardio and the week:** `js/week.js`. The Fasted cardio chain counts whole weeks with 5 days of 30 minutes or more.
Today > Week shows the plan. `state.week` repeats, and `state.planDays` holds single days that differ from it. Cardio
and gym tick themselves from the log.

**Workouts:** `js/workouts.js` holds ready-made programmes. One is copied into your data only when you do a workout from it
or follow it. Train > Browse shows every programme on its own card with its own colour.

**No dairy:** `js/dairy.js`. Set ahead of time from Recipes or Plan. Recipes swap butter for dripping and milk for almond
milk, drop cheese where the dish still works, and hide the rest. It adds a No dairy chain.

**Barcode check:** `js/packet.js` asks Open Food Facts for the calories and for milk. A missing ingredient list is shown as
not known, never as dairy free. Scanned foods work again without signal. Dripping on a plate is counted in Adjust.

**Garmin:** steps, sleep and resting heart rate from a Garmin Connect screenshot, or typed. `js/ocr.js` reads the words on
the phone, and `js/garmin.js` matches each number to its title by position. Nothing is saved until it's checked. A short
night, or a resting heart rate 5 above the 28-day usual, says to keep last time's weights. Garmin's calories are left out.

**Weekly balance:** **Train → History** counts hard sets by muscle group (`js/balance.js`), against the programme's
plan for that week. Each exercise counts once, for its main muscle, worked out from its name; one it can't place isn't
counted until you set it. It warns when over 40% of 20 or more sets are arms, and late in the week when chest, back or
legs have none, or under 6 of 40 or more. Today shows the same line.

**Recipes:** **Food → Recipes** has Vince Gironda meals and Mike Dolce style recipes (`js/recipes.js`). Every one is a list of
ingredients in grams, so its calories, protein, carbs and fat are added up, never typed in. Methods are written for the app.
To add one, give its `parts`; a food that isn't in the table yet goes in `FOODS`.

**A day of eating:** **Food → Plan** picks a recipe and portion for each meal, today or tomorrow (`js/day.js`), to land on the
calories and protein you've set, around anything already logged. Meals from the last three days are less likely, and liver
comes up once a week at most. **Ate it** logs a meal with its `planId`; deleting that meal puts it back on the plan. Plans
are kept in `dayPlans`.

**Calories from your own numbers:** **Body → What you really burn** (`js/burn.js`) works out maintenance from three weeks of
weigh-ins and food, leaving out the first week, and offers a new target of at most 200 kcal either way, every two weeks at most.

**Evening out the programme:** **Train → History** offers to swap extra arm lifts for back lifts (`evenOut` in `js/balance.js`)
when the programme plans over 1.3 times as many arm sets as back sets. Nothing changes until it's accepted.

**The old app is view only** on a phone that holds this version's data (`LOOK` in `gym-fuel/app.js`). A button there turns
logging back on.

**What to lift next:** each exercise on the log gets a weight from its last sessions (`js/next.js`). Every set at the
heaviest weight reaching the top of the rep range moves it up 2.5 kg (1 kg under 20 kg). Missing the bottom twice running,
or by a third, brings it down. When the programme moves to a new rep range, the weight is converted to match. With no sessions it starts a little under the best lift.
In between, the aim is one more rep than last time. Exercises with no weight climb in reps, and holds in steps of 5 seconds.
A lift done on two days of a routine builds on its own last session for that day, if that was within 3 weeks. Special
techniques and plans with a different weight each set get no suggestion.

**Saved videos:** **Train → Videos** keeps links to workout videos (`js/videos.js`), loaded from a JSON list, pasted, or
shared to the installed app from another Android app. The list lives in the log on the phone and in its backups, never
in this repo. A list can also be linked tables (`source_videos`, `exercises`, `video_exercises`); names it's unsure of are
shown as guesses until you confirm them, and loading it again keeps your changes. A video whose description doesn't name the exercise says so until you fill it in. Start fresh keeps the list.

## Rules worth knowing
- **PR badge:** a session gets one when an exercise beats its earlier best estimated 1-rep max. A first time doesn't count.
- **No weed, No energy drinks, other "No" chains:** days count from day 1 on their own. A tick confirms a day; a
  missed tick doesn't break it. "I slipped" does, and day 1 is the next day.
- **Gym:** weeks (Monday to Sunday) with 4 completed sessions. The first week starts on a Friday, so it needs 2.
- **Straight talk:** at most one card a week on Today, from fixed rules on the log (no AI): the biggest problem and one
  fix, or that the week was good. The rules are in `js/talk.js`, in order. None may advise eating less or training hurt.
- **Background photos:** every screen has its own, and they move on by one each time the app opens. The app's are
  `gym-fuel/bg.jpg` and `photos/`; any can be hidden in More. Ones added on the phone join them, kept in the browser
  database `ironeggs-backgrounds`, never in the repo, a backup or Drive.
- **Clean eating:** yes counts, no breaks, unanswered does neither.
- **Blocks:** 28 days, each with its own targets and usual meals. Starting targets keep the calories and protein already set.
- **Swaps:** today only unless "Change my programme too" is ticked. Sets already logged stay under the first exercise.
- **Backup:** Drive uploads as soon as a session is completed. If it fails or is off, a warning stays on every screen
  until the session is backed up. A backup written by another copy of the app is never replaced by a log that lacks
  some of its entries: the bar at the top offers to add them or keep both. File names start `iron-and-eggs-2027`, so the current app's Drive backups are never touched.

## Files
| File | Job |
|---|---|
| `js/importer.js` | Import, the record-by-record check, following the old app |
| `js/chains.js`, `js/blocks.js`, `js/training.js`, `js/talk.js` | The rules, with no page code |
| `js/backup.js`, `js/drive.js` | Backup files, Google Drive upload and restore |
| `js/store.js` | Loading and saving (`ironeggs.v2`, `ironeggs.drafts`) |
| `js/view-*.js`, `js/ui.js`, `js/charts.js` | The screens |

Photos stay in the browser database `gymfuel-photos`, shared with the current app. The Google client id is public by
design. There is no client secret; access tokens stay in memory, and photo AI keys are kept out of the data and backups.

## Still only in the current app
Diary and YouTube, the fasting timer, gyms, tempo, the nutrition-label reader, recipe methods,
share cards and Coach Mike. Their data is imported and kept.

## Tests
```bash
node --test iron-eggs/tests/logic.test.mjs
node iron-eggs/tests/app.test.mjs      # needs Playwright; runs the real current app too
```
