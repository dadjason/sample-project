using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.AspNetCore.Mvc.Testing;
using SampleProject.Api.Features.Todo;

namespace SampleProject.Api.Tests.Features.Todo;

public class TodoEndpointsTests : IClassFixture<WebApplicationFactory<Program>>
{
    private static readonly JsonSerializerOptions JsonOptions = new(JsonSerializerDefaults.Web);

    private readonly WebApplicationFactory<Program> _factory;

    public TodoEndpointsTests(WebApplicationFactory<Program> factory)
    {
        _factory = factory;
    }

    private HttpClient CreateClient() => _factory.CreateClient();

    private static async Task<JsonElement> CreateTodoAsync(HttpClient client, string task, string deadline, string? details = null)
    {
        var response = await client.PostAsJsonAsync("/api/todos", new { task, deadline, details });
        response.EnsureSuccessStatusCode();
        return await response.Content.ReadFromJsonAsync<JsonElement>(JsonOptions);
    }

    [Fact]
    public async Task GetTodos_ReturnsSeededTodosWithNestedChildren()
    {
        using var client = CreateClient();

        // Act
        var response = await client.GetAsync("/api/todos");

        // Assert
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        var todos = await response.Content.ReadFromJsonAsync<JsonElement[]>(JsonOptions);
        Assert.NotNull(todos);
        // Other tests in this fixture share the store, so assert the seeded
        // todos are present rather than an exact total count.
        var plan = todos.Single(t => t.GetProperty("task").GetString() == "Plan the sample project");
        Assert.Equal(3, plan.GetProperty("children").GetArrayLength());
        Assert.Contains(todos, t => t.GetProperty("task").GetString() == "Review the foundational requirements");
    }

    [Fact]
    public async Task GetTodo_Overdue_WhenIncompleteAndDeadlineBeforeToday()
    {
        using var client = CreateClient();
        var today = DateOnly.FromDateTime(DateTime.UtcNow);

        // Act
        var todo = await CreateTodoAsync(client, "Past due", today.AddDays(-1).ToString("yyyy-MM-dd"));

        // Assert
        Assert.True(todo.GetProperty("isOverdue").GetBoolean());
    }

    [Fact]
    public async Task GetTodo_NotOverdue_WhenDeadlineIsToday()
    {
        using var client = CreateClient();
        var today = DateOnly.FromDateTime(DateTime.UtcNow);

        // Act
        var todo = await CreateTodoAsync(client, "Due today", today.ToString("yyyy-MM-dd"));

        // Assert
        Assert.False(todo.GetProperty("isOverdue").GetBoolean());
    }

    [Fact]
    public async Task GetTodo_NotOverdue_WhenCompletedAndDeadlineInPast()
    {
        using var client = CreateClient();
        var today = DateOnly.FromDateTime(DateTime.UtcNow);
        var todo = await CreateTodoAsync(client, "Done late", today.AddDays(-1).ToString("yyyy-MM-dd"));

        // Act
        var patch = await client.PatchAsJsonAsync($"/api/todos/{todo.GetProperty("id").GetString()}/completed", new { isCompleted = true });
        patch.EnsureSuccessStatusCode();
        var updated = await patch.Content.ReadFromJsonAsync<JsonElement>(JsonOptions);

        // Assert
        Assert.False(updated.GetProperty("isOverdue").GetBoolean());
    }

    [Fact]
    public async Task PostTodo_Invalid_Returns400()
    {
        using var client = CreateClient();

        // Act
        var response = await client.PostAsJsonAsync("/api/todos", new { task = "", deadline = "2026-12-31" });

        // Assert
        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
    }

    [Fact]
    public async Task PostTodo_MissingDeadline_Returns400()
    {
        using var client = CreateClient();

        // Act
        var response = await client.PostAsJsonAsync("/api/todos", new { task = "No deadline" });

        // Assert
        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
    }

    [Fact]
    public async Task PostTodo_DetailsTooLong_Returns400()
    {
        using var client = CreateClient();

        // Act
        var response = await client.PostAsJsonAsync("/api/todos", new { task = "Long details", deadline = "2026-12-31", details = new string('x', 2001) });

        // Assert
        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
    }

    [Fact]
    public async Task PostChild_ToChild_Returns404()
    {
        using var client = CreateClient();
        var parent = await CreateTodoAsync(client, "Parent", "2026-12-31");
        var childResponse = await client.PostAsJsonAsync(
            $"/api/todos/{parent.GetProperty("id").GetString()}/children",
            new { task = "Child", deadline = "2026-12-31" });
        childResponse.EnsureSuccessStatusCode();
        var child = await childResponse.Content.ReadFromJsonAsync<JsonElement>(JsonOptions);

        // Act
        var grandchild = await client.PostAsJsonAsync(
            $"/api/todos/{child.GetProperty("id").GetString()}/children",
            new { task = "Grandchild", deadline = "2026-12-31" });

        // Assert
        Assert.Equal(HttpStatusCode.NotFound, grandchild.StatusCode);
    }

    [Fact]
    public async Task GetTodo_ReturnsTodo()
    {
        using var client = CreateClient();
        var created = await CreateTodoAsync(client, "Fetch me", "2026-12-31");

        // Act
        var response = await client.GetAsync($"/api/todos/{created.GetProperty("id").GetString()}");

        // Assert
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        var todo = await response.Content.ReadFromJsonAsync<JsonElement>(JsonOptions);
        Assert.Equal("Fetch me", todo.GetProperty("task").GetString());
    }

    [Fact]
    public async Task PutTodo_UpdatesFields()
    {
        using var client = CreateClient();
        var created = await CreateTodoAsync(client, "Before", "2026-12-31");

        // Act
        var response = await client.PutAsJsonAsync(
            $"/api/todos/{created.GetProperty("id").GetString()}",
            new { task = "After", deadline = "2027-01-15", details = "Updated" });

        // Assert
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        var todo = await response.Content.ReadFromJsonAsync<JsonElement>(JsonOptions);
        Assert.Equal("After", todo.GetProperty("task").GetString());
        Assert.Equal("2027-01-15", todo.GetProperty("deadline").GetString());
        Assert.Equal("Updated", todo.GetProperty("details").GetString());
    }

    [Fact]
    public async Task PutTodo_Missing_Returns404()
    {
        using var client = CreateClient();

        // Act
        var response = await client.PutAsJsonAsync(
            $"/api/todos/{Guid.NewGuid()}",
            new { task = "Nope", deadline = "2026-12-31" });

        // Assert
        Assert.Equal(HttpStatusCode.NotFound, response.StatusCode);
    }

    [Fact]
    public async Task PatchCompleted_Missing_Returns404()
    {
        using var client = CreateClient();

        // Act
        var response = await client.PatchAsJsonAsync(
            $"/api/todos/{Guid.NewGuid()}/completed",
            new { isCompleted = true });

        // Assert
        Assert.Equal(HttpStatusCode.NotFound, response.StatusCode);
    }

    [Fact]
    public async Task GetTodo_Missing_Returns404()
    {
        using var client = CreateClient();

        // Act
        var response = await client.GetAsync($"/api/todos/{Guid.NewGuid()}");

        // Assert
        Assert.Equal(HttpStatusCode.NotFound, response.StatusCode);
    }

    [Fact]
    public async Task DeleteTodo_Returns204()
    {
        using var client = CreateClient();
        var todo = await CreateTodoAsync(client, "To delete", "2026-12-31");

        // Act
        var response = await client.DeleteAsync($"/api/todos/{todo.GetProperty("id").GetString()}");

        // Assert
        Assert.Equal(HttpStatusCode.NoContent, response.StatusCode);
    }

    [Fact]
    public async Task DeleteTodo_Missing_Returns404()
    {
        using var client = CreateClient();

        // Act
        var response = await client.DeleteAsync($"/api/todos/{Guid.NewGuid()}");

        // Assert
        Assert.Equal(HttpStatusCode.NotFound, response.StatusCode);
    }
}
