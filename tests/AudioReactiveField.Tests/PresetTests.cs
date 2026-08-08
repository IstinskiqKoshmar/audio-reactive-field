using AudioReactiveField.Models;

namespace AudioReactiveField.Tests;

public sealed class PresetTests
{
    [Test]
    public void Validate_DefaultPreset_IsValid()
    {
        var preset = new PresetRequest { Name = "My field" };
        Assert.That(preset.Validate(), Is.Empty);
    }

    [Test]
    public void Validate_RejectsUnknownVisualizationMode()
    {
        var preset = new PresetRequest { Name = "Broken", Mode = "unknown" };
        Assert.That(preset.Validate(), Does.ContainKey(nameof(PresetRequest.Mode)));
    }

    [Test]
    public void Validate_RejectsOutOfRangeSignalValues()
    {
        var preset = new PresetRequest { Name = "Broken", Sensitivity = 9, Smoothing = 2, Trail = 0 };
        var errors = preset.Validate();
        Assert.Multiple(() =>
        {
            Assert.That(errors, Does.ContainKey(nameof(PresetRequest.Sensitivity)));
            Assert.That(errors, Does.ContainKey(nameof(PresetRequest.Smoothing)));
            Assert.That(errors, Does.ContainKey(nameof(PresetRequest.Trail)));
        });
    }
}
