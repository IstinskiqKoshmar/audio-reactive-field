using AudioReactiveField.Data;
using AudioReactiveField.Models;

var builder = WebApplication.CreateBuilder(args);
builder.Services.ConfigureHttpJsonOptions(options =>
    options.SerializerOptions.PropertyNamingPolicy = System.Text.Json.JsonNamingPolicy.CamelCase);
builder.Services.AddSingleton<FieldDatabase>();

var app = builder.Build();
app.UseDefaultFiles();
app.UseStaticFiles();

var database = app.Services.GetRequiredService<FieldDatabase>();
database.Initialize();

app.MapGet("/api/presets", (FieldDatabase db) => Results.Ok(db.GetPresets()));
app.MapGet("/api/sessions", (FieldDatabase db) => Results.Ok(db.GetRecentSessions(8)));
app.MapPost("/api/presets", (PresetRequest request, FieldDatabase db) =>
{
    var errors = request.Validate();
    return errors.Count > 0 ? Results.ValidationProblem(errors) : Results.Ok(db.SavePreset(request));
});
app.MapPost("/api/sessions", (SessionRequest request, FieldDatabase db) =>
{
    if (request.DurationSeconds is < 0 or > 86400 || request.PeakLevel is < 0 or > 1)
    {
        return Results.BadRequest(new { message = "Invalid session metrics." });
    }
    db.SaveSession(request);
    return Results.Ok(new { saved = true });
});
app.MapGet("/api/health", () => Results.Ok(new { status = "healthy", bins = 32, database = "SQLite" }));
app.Run();

public partial class Program;
