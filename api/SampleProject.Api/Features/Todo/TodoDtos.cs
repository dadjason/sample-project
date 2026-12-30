using System.ComponentModel.DataAnnotations;

namespace SampleProject.Api.Features.Todo;

public sealed record CreateTodoRequest(
    [Required(ErrorMessage = "Task is required.")]
    [StringLength(500, ErrorMessage = "Task must be 500 characters or fewer.")]
    string Task,
    [Required(ErrorMessage = "Deadline is required.")]
    DateOnly? Deadline,
    [StringLength(2000, ErrorMessage = "Details must be 2000 characters or fewer.")]
    string? Details = null);

public sealed record UpdateTodoRequest(
    [Required(ErrorMessage = "Task is required.")]
    [StringLength(500, ErrorMessage = "Task must be 500 characters or fewer.")]
    string Task,
    [Required(ErrorMessage = "Deadline is required.")]
    DateOnly? Deadline,
    [StringLength(2000, ErrorMessage = "Details must be 2000 characters or fewer.")]
    string? Details = null);

public sealed record SetCompletedRequest(bool IsCompleted);

/// <summary>
/// A todo as returned to clients. <see cref="IsOverdue"/> is computed against
/// the server's current date: an incomplete todo whose deadline has passed.
/// Children are nested under their parent; a child never has children.
/// </summary>
public sealed record TodoResponse(
    Guid Id,
    string Task,
    DateOnly Deadline,
    bool IsCompleted,
    string? Details,
    Guid? ParentId,
    bool IsOverdue,
    DateTimeOffset CreatedAt,
    DateTimeOffset? CompletedAt,
    IReadOnlyList<TodoResponse> Children);
