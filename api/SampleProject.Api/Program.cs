using SampleProject.Api.Features.Todo;

var builder = WebApplication.CreateBuilder(args);

// In-memory todo store, shared for the lifetime of the process.
builder.Services.AddSingleton<TodoStore>();
builder.Services.AddSingleton<Func<DateOnly>>(() => DateOnly.FromDateTime(DateTime.UtcNow));

// Allow the Vite dev server (http://localhost:5173) to call the API.
builder.Services.AddCors(options =>
{
    options.AddDefaultPolicy(policy =>
        policy.WithOrigins("http://localhost:5173")
            .AllowAnyHeader()
            .AllowAnyMethod());
});

// Built-in Minimal API validation: DataAnnotations on request types are
// enforced before handlers run, returning 400 ProblemDetails on failure.
builder.Services.AddValidation();

// Learn more about configuring OpenAPI at https://aka.ms/aspnet/openapi
builder.Services.AddOpenApi();

var app = builder.Build();

// Configure the HTTP request pipeline.
if (app.Environment.IsDevelopment())
{
    app.MapOpenApi();
}

app.UseCors();

app.MapTodoEndpoints();

TodoSeedData.Seed(app.Services.GetRequiredService<TodoStore>(), app.Services.GetRequiredService<Func<DateOnly>>());

app.Run();

// Exposed so WebApplicationFactory<Program> can host the app in tests.
public partial class Program;
