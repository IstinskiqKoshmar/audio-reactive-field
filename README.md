# Audio Reactive Field

A real-time creative coding instrument where 32 Web Audio FFT bins directly drive canvas geometry.

## Inputs and modes

- Built-in layered oscillator signal
- Live microphone input
- Local MP3, WAV, or OGG file
- Bars, radial, and flowing field geometry
- Aurora, ember, ice, and monochrome palettes
- Adjustable sensitivity, analyser smoothing, and trail decay

Presets and session telemetry are stored by a C# API in SQLite. Audio remains inside the browser and is never uploaded.

## Stack

- C# / ASP.NET Core 8
- SQLite with parameterized SQL
- Web Audio API with a 64-point FFT / 32 frequency bins
- Canvas 2D rendering
- HTML, CSS, dependency-free JavaScript
- NUnit

## Run

```powershell
dotnet run --project src/AudioReactiveField
```

Click **Start generated signal** before using the visualizer; browsers require a user gesture before audio playback.

## Test

```powershell
dotnet test
```

## Privacy

Microphone and audio-file signals are processed locally by the browser. Only preset values and anonymous session metrics are sent to the C# backend.
