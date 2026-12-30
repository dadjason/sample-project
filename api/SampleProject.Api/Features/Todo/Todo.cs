namespace SampleProject.Api.Features.Todo;

/// <summary>
/// A single to-do. Top-level items have <see cref="ParentId"/> set to <c>null</c>;
/// children reference their parent. Depth is capped at two levels, so a child
/// can never itself have children.
/// </summary>
public sealed class Todo
{
    public required Guid Id { get; init; }

    public required string Task { get; set; }

    public required DateOnly Deadline { get; set; }

    public bool IsCompleted { get; set; }

    public string? Details { get; set; }

    public Guid? ParentId { get; init; }

    // Audit metadata. Neither field is required to satisfy the functional
    // requirements; they are retained to support deterministic ordering
    // (CreatedAt) and completion history (CompletedAt).
    public DateTimeOffset CreatedAt { get; init; }

    public DateTimeOffset? CompletedAt { get; set; }
}
