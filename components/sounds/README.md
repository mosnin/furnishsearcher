The Aurora preset and Web Audio renderer come from React Bits by David Haz.
The preset is unmodified. The renderer exposes one additional function,
`unlockSound`, to resume the same AudioContext on the original signup gesture.
The welcome uses the requested settings after the first workspace is saved.

- https://github.com/DavidHDev/react-bits/blob/main/src/sounds/ts/aurora.ts
- https://github.com/DavidHDev/react-bits/blob/main/src/sounds/ts/react-bits-sound.ts
