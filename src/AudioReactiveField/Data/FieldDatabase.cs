using AudioReactiveField.Models;
using Microsoft.Data.Sqlite;

namespace AudioReactiveField.Data;

public sealed class FieldDatabase
{
    private readonly string _connectionString;

    public FieldDatabase(IWebHostEnvironment environment)
    {
        var directory = Path.Combine(environment.ContentRootPath, "App_Data");
        Directory.CreateDirectory(directory);
        _connectionString = $"Data Source={Path.Combine(directory, "audio-reactive-field.db")}";
    }

    public void Initialize()
    {
        using var connection = Open();
        using var command = connection.CreateCommand();
        command.CommandText = """
            CREATE TABLE IF NOT EXISTS Presets (
                Id INTEGER PRIMARY KEY AUTOINCREMENT,
                Name TEXT NOT NULL UNIQUE,
                Mode TEXT NOT NULL,
                Palette TEXT NOT NULL,
                Sensitivity REAL NOT NULL,
                Smoothing REAL NOT NULL,
                Trail REAL NOT NULL,
                IsBuiltIn INTEGER NOT NULL DEFAULT 0
            );
            CREATE TABLE IF NOT EXISTS Sessions (
                Id INTEGER PRIMARY KEY AUTOINCREMENT,
                CreatedAt TEXT NOT NULL,
                InputType TEXT NOT NULL,
                Mode TEXT NOT NULL,
                DurationSeconds INTEGER NOT NULL,
                PeakLevel REAL NOT NULL
            );
            """;
        command.ExecuteNonQuery();
        SeedPresets(connection);
    }

    public IReadOnlyList<AudioPreset> GetPresets()
    {
        using var connection = Open();
        using var command = connection.CreateCommand();
        command.CommandText = """
            SELECT Id, Name, Mode, Palette, Sensitivity, Smoothing, Trail, IsBuiltIn
            FROM Presets ORDER BY IsBuiltIn DESC, Id;
            """;
        using var reader = command.ExecuteReader();
        var presets = new List<AudioPreset>();
        while (reader.Read())
        {
            presets.Add(new AudioPreset(reader.GetInt64(0), reader.GetString(1), reader.GetString(2),
                reader.GetString(3), reader.GetDouble(4), reader.GetDouble(5), reader.GetDouble(6), reader.GetBoolean(7)));
        }
        return presets;
    }

    public AudioPreset SavePreset(PresetRequest request)
    {
        using var connection = Open();
        using var command = connection.CreateCommand();
        command.CommandText = """
            INSERT INTO Presets (Name, Mode, Palette, Sensitivity, Smoothing, Trail, IsBuiltIn)
            VALUES ($name, $mode, $palette, $sensitivity, $smoothing, $trail, 0)
            ON CONFLICT(Name) DO UPDATE SET
                Mode = excluded.Mode,
                Palette = excluded.Palette,
                Sensitivity = excluded.Sensitivity,
                Smoothing = excluded.Smoothing,
                Trail = excluded.Trail
            RETURNING Id, Name, Mode, Palette, Sensitivity, Smoothing, Trail, IsBuiltIn;
            """;
        command.Parameters.AddWithValue("$name", request.Name.Trim());
        command.Parameters.AddWithValue("$mode", request.Mode);
        command.Parameters.AddWithValue("$palette", request.Palette);
        command.Parameters.AddWithValue("$sensitivity", request.Sensitivity);
        command.Parameters.AddWithValue("$smoothing", request.Smoothing);
        command.Parameters.AddWithValue("$trail", request.Trail);
        using var reader = command.ExecuteReader();
        reader.Read();
        return new AudioPreset(reader.GetInt64(0), reader.GetString(1), reader.GetString(2), reader.GetString(3),
            reader.GetDouble(4), reader.GetDouble(5), reader.GetDouble(6), reader.GetBoolean(7));
    }

    public void SaveSession(SessionRequest request)
    {
        using var connection = Open();
        using var command = connection.CreateCommand();
        command.CommandText = """
            INSERT INTO Sessions (CreatedAt, InputType, Mode, DurationSeconds, PeakLevel)
            VALUES ($createdAt, $inputType, $mode, $duration, $peak);
            """;
        command.Parameters.AddWithValue("$createdAt", DateTimeOffset.UtcNow.ToString("O"));
        command.Parameters.AddWithValue("$inputType", request.InputType);
        command.Parameters.AddWithValue("$mode", request.Mode);
        command.Parameters.AddWithValue("$duration", request.DurationSeconds);
        command.Parameters.AddWithValue("$peak", request.PeakLevel);
        command.ExecuteNonQuery();
    }

    public IReadOnlyList<SessionHistory> GetRecentSessions(int limit)
    {
        using var connection = Open();
        using var command = connection.CreateCommand();
        command.CommandText = """
            SELECT Id, CreatedAt, InputType, Mode, DurationSeconds, PeakLevel
            FROM Sessions ORDER BY Id DESC LIMIT $limit;
            """;
        command.Parameters.AddWithValue("$limit", limit);
        using var reader = command.ExecuteReader();
        var sessions = new List<SessionHistory>();
        while (reader.Read())
        {
            sessions.Add(new SessionHistory(reader.GetInt64(0), DateTimeOffset.Parse(reader.GetString(1)),
                reader.GetString(2), reader.GetString(3), reader.GetInt32(4), reader.GetDouble(5)));
        }
        return sessions;
    }

    private SqliteConnection Open()
    {
        var connection = new SqliteConnection(_connectionString);
        connection.Open();
        return connection;
    }

    private static void SeedPresets(SqliteConnection connection)
    {
        PresetRequest[] presets =
        [
            new() { Name = "Aurora Field", Mode = "field", Palette = "aurora", Sensitivity = 1.2, Smoothing = .82, Trail = .12 },
            new() { Name = "Solar Radial", Mode = "radial", Palette = "ember", Sensitivity = 1.35, Smoothing = .74, Trail = .18 },
            new() { Name = "Ice Bars", Mode = "bars", Palette = "ice", Sensitivity = 1.05, Smoothing = .68, Trail = .28 },
            new() { Name = "Mono Pulse", Mode = "field", Palette = "mono", Sensitivity = 1.5, Smoothing = .88, Trail = .08 }
        ];
        foreach (var preset in presets)
        {
            using var command = connection.CreateCommand();
            command.CommandText = """
                INSERT OR IGNORE INTO Presets (Name, Mode, Palette, Sensitivity, Smoothing, Trail, IsBuiltIn)
                VALUES ($name, $mode, $palette, $sensitivity, $smoothing, $trail, 1);
                """;
            command.Parameters.AddWithValue("$name", preset.Name);
            command.Parameters.AddWithValue("$mode", preset.Mode);
            command.Parameters.AddWithValue("$palette", preset.Palette);
            command.Parameters.AddWithValue("$sensitivity", preset.Sensitivity);
            command.Parameters.AddWithValue("$smoothing", preset.Smoothing);
            command.Parameters.AddWithValue("$trail", preset.Trail);
            command.ExecuteNonQuery();
        }
    }
}
