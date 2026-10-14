* The (tentative) app name is Convocab


* It is a web app that provides real-time transcription & contextual flashcards:
   * The purpose of this app is to help users learn a language by providing live transcripts for youtube videos or their own conversations in their language of choice.
   * For now, this will solely include Mandarin (Chinese, traditional).
   * The app UI will all be in English.


1. Users will either upload an audio clip (up to 30 minutes) OR insert a youtube link
   1. If it is a Youtube link, the transcript of the video can just be taken directly (using the Youtube API?)
   2. If it is a self-uploaded audio recording, the audio clip will have to be transcribed live. (Help provide some information on what kind of packages / APIs can help with this).


2. Upon the transcription process completed, the user will have a side-by-side display including…
   1. Playback visuals & controls - Either the Youtube video playback on the left OR A view of the audio waveform, also with some playback controls
   2. A live transcription on the right-hand side, resizable. The current word/phrase that is being pronounced will be highlighted in blue (or a customizable color) as the video/audio progresses.
   3. The video will take up the left half of the screen while the transcription display will take up the right half.


3. At any moment, the user can highlight a word / phrase within the right-hand side transcription. Upon doing this…
   1. A little pop-up window appears, displaying the characters, the pronunciation above them (in pinyin or zhuyin), and the english translation.
      1. In this window, there is an option to “Save” (a button). Clicking this will save the word / phrase to a custom user list.
      2. The pop up has a small “x” button to close the window. Alternatively, the user can simply click outside of the box anywhere to close the window
      3. Only 1 pop-up can be displayed at a time.
      4. Users may do this while the video is still going, in which case the pop up needs to appear and remain static regardless of whether or not the words are still in the transcription window or not




4. Playback controls:
   1. Pause, unpause, speed (Youtube already has all these functions; this is mainly for the audio clip playback view).


5. Review list:
   1. Upon exiting the transcription screen, the user will have a larger pop-up displaying all the words that were saved to the list, before returning to the homescreen
   2. The user has an option to select a “review” button from the homescreen, detailing the words used.
   3. For each word, there is a horizontally-lengthed box that includes:
      1. Left-hand side:
         1. The character(s)
         2. The pronunciation above each character
         3. A speaker icon which uses text-to-speech to pronounce the word/phrase
      2. Right hand side:
         1. English Translation


6. Flashcards:
   1. In the review page, there is a flashcards button in the top left, allowing the user to move through the list of words like a set of flashcards.
   2. The flashcards have controls are relatively minimal but include all the necessary options:
      1. By default, the word/phrase is read out using a text-to-speech function. The front face of the card will include the characters (or text), and pronunciation above them (pinyin or zhuyin option).
      2. Clicking the card will “turn over” the card, displaying the translation
      3. There will be a correct/incorrect function helping you determine which ones you got correct or incorrect:
         1. These will saved to a list for the end of the
   3. You can access/customize flashcard settings either…
      1. On the flashcards page or…
      2. Before clicking on the flashcards button (There is a settings button next to the flashcards button, with a dropdown list)
      3. The settings include…
         1. # of flashcards you want to go through
         2. Which “word bank” you want to go through
         3. The option to include pronunciation, characters, or audio (text-to-speech for the flashcard) in a checklist format (1 must be selected minimum)
         4. 

7. Importing/exporting words / phrases
   1. Your saved banks can be exported in a .txt format, which can be uploaded / imported every time you use the app. This is supposed to be a secondary “backup” in case the login database function does not work


8. More important considerations:
   1. User login:
      1. A database system should be included, where user words can be stored and remembered for later. Recommend what can be used for this and describe how to connect to some well-known databases (if you can’t do this yourself)
         1. This of course means that user login needs to be included and relatively secure. Perhaps include functions like being able to log in through Google?
   2. Connecting to the Youtube API
   3. Text-to-speech and speech-to-text APIs/packages


*For these APIs & databases,elaborate on what options are available.