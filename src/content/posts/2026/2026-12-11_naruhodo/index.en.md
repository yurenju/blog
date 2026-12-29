---
title: "Manga I Could Buy but Couldn't Read: No More Waiting for Chinese Translations"
---
Manga has been part of my reading life since I was a kid. Because of limited storage space, though, I've always been quite restrained about buying physical volumes. When Chinese-language ebooks became widely available in Taiwan, I felt lucky and slowly started collecting complete series, from *Vinland Saga* and *The Fable* to *Delicious in Dungeon* and *Historie*. No matter how much manga I bought, it never took up any shelf space.

There was one series I never managed to collect, though: Naoki Urasawa's *20th Century Boys*. When he announced in 2021 that his manga would be released digitally, I was thrilled. But five years went by and a Chinese edition of *20th Century Boys* never came out. After waiting long enough, I forgot about it. Recently the same thing happened with a new series I'd been following, *Robō no Fujii* (literally "Passerby Fujii", not yet published in English). The Chinese edition stopped partway through, yet when I opened Kindle manga on Amazon Japan, the Japanese edition had already been released in full.

The good news is that in the age of AI, building software to translate Japanese manga isn't that hard.

I recently built a browser extension called Naruhodo. It works like Google Translate for manga: while you're reading manga in your browser, press the translate button and it translates the Japanese text on the page into Chinese. During translation, Naruhodo maintains a set of translation notes that record the names and proper nouns it has already translated, so that translations stay as consistent as possible from chapter to chapter.

![naruhodo-hero.webp](./assets/naruhodo-hero.webp)

That said, it only works in the browser. It doesn't support e-paper devices or mobile apps, so you'll need to read on a computer.

Naruhodo doesn't upload whole page images to an LLM API. On first run, it downloads a machine learning model that runs locally. That model finds the speech bubbles and extracts the Japanese text on your own machine, and only the text is sent out for translation. Image data is never uploaded to the LLM. As a rule, the data sent out is limited to what translation actually requires.

![naruhodo-flow.webp](./assets/naruhodo-flow.webp)

Because I'm also studying Japanese, I added a number of learning features. For example, there's a "learning mode" that shows kanji, kana readings, and romaji by default, while the Chinese translation only appears when you hover over it with the mouse. There's also a pronunciation feature. This lets me read through the text on my own first, and only look at the Chinese translation when I really can't figure it out.

![naruhodo-learn.webp](./assets/naruhodo-learn.webp)

It started out as a browser extension just for my own use. Later I realized other people had the same need, so I developed it into the Naruhodo service. Calling an LLM API still costs money, so I added a simple payment feature. It runs roughly US$4 to 5 a month and lets you translate 3,000 pages a month, which is about 10 to 15 volumes.

If this sounds useful, you can download and install it from the [official website](https://naruhodo.page/en/). If you'd rather not pay a fixed monthly fee, you can bring your own Anthropic API key instead and pay only for what you use (I may switch to another LLM specialized for translation later). If you want to know how it works, or want to build something similar, Naruhodo is also an [open source project](https://github.com/yurenju/naruhodo-manga-translator). You're free to read the code or fork it into your own project. I don't have the bandwidth to manage outside contributions right now, though, so I'm not accepting external pull requests for the time being.

If you run into translation issues or want to discuss anything, you can post in [GitHub Discussions](https://github.com/yurenju/naruhodo-manga-translator/discussions/categories/general). When time allows, I'll fix what I can.

Coming back to where I started: I've now bought *20th Century Boys* on Kindle manga from Amazon Japan, along with the later volumes of *Robō no Fujii* that haven't been published in Taiwan yet, and *Hon nara Uru Hodo* (roughly "Books Enough to Sell"). Today, being able to write software more easily lets me get past the language barrier and enjoy the fresh excitement of an author's latest work. I can even follow the newest chapters as they're serialized on Shonen Jump+ and in weekly shōnen magazines. I feel truly lucky.
