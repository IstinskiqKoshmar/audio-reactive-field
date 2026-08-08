namespace AudioReactiveField.Models;

public sealed class PresetRequest
{
    public string Name { get; init; } = string.Empty;
    public string Mode { get; init; } = "field";
    public string Palette { get; init; } = "aurora";
    public double Sensitivity { get; init; } = 1.15;
    public double Smoothing { get; init; } = .78;
    public double Trail { get; init; } = .16;

    public Dictionary<string, string[]> Validate()
    {
        var errors = new Dictionary<string, string[]>();
        if (string.IsNullOrWhiteSpace(Name) || Name.Trim().Length is < 2 or > 40)
            errors[nameof(Name)] = ["Preset name must contain 2–40 characters."];
        if (!new[] { "bars", "radial", "field" }.Contains(Mode))
            errors[nameof(Mode)] = ["Mode must be bars, radial, or field."];
        if (!new[] { "aurora", "ember", "ice", "mono" }.Contains(Palette))
            errors[nameof(Palette)] = ["Choose a supported palette."];
        if (Sensitivity is < .25 or > 3)
            errors[nameof(Sensitivity)] = ["Sensitivity must be between 0.25 and 3."];
        if (Smoothing is < 0 or > .99)
            errors[nameof(Smoothing)] = ["Smoothing must be between 0 and 0.99."];
        if (Trail is < .02 or > 1)
            errors[nameof(Trail)] = ["Trail must be between 0.02 and 1."];
        return errors;
    }
}

public sealed record AudioPreset(
    long Id,
    string Name,
    string Mode,
    string Palette,
    double Sensitivity,
    double Smoothing,
    double Trail,
    bool IsBuiltIn);

public sealed class SessionRequest
{
    public string InputType { get; init; } = "demo";
    public string Mode { get; init; } = "field";
    public int DurationSeconds { get; init; }
    public double PeakLevel { get; init; }
}

public sealed record SessionHistory(
    long Id,
    DateTimeOffset CreatedAt,
    string InputType,
    string Mode,
    int DurationSeconds,
    double PeakLevel);
