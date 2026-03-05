using Microsoft.AspNetCore.SignalR;
using Raffle.Services;

namespace Raffle.Hubs;

public class RaffleHub(RaffleService raffle, IConfiguration config) : Hub
{
    private const string AdminGroup = "Admins";

    // ── Connection lifecycle ─────────────────────────────────────────────────

    public override async Task OnDisconnectedAsync(Exception? exception)
    {
        var guest = raffle.Disconnect(Context.ConnectionId);
        if (guest != null)
        {
            await Clients.All.SendAsync("GuestLeft", new
            {
                count = raffle.ConnectedCount(),
                guestId = guest.Id.ToString()
            });
            await Clients.Group(AdminGroup).SendAsync("AdminGuestUpdate", new
            {
                guests = raffle.GetGuestDtos(),
                eligibleCount = raffle.EligibleCount(),
                count = raffle.ConnectedCount()
            });
        }
        await base.OnDisconnectedAsync(exception);
    }

    // ── Guest actions ────────────────────────────────────────────────────────

    public async Task JoinRaffle(string name, string cookieId)
    {
        if (string.IsNullOrWhiteSpace(name) || name.Length > 50)
        {
            await Clients.Caller.SendAsync("Error", "Invalid name.");
            return;
        }

        var (guest, isNew) = raffle.JoinOrReconnect(cookieId, name, Context.ConnectionId);
        var snapshot = raffle.GetGuestSnapshot(guest);

        // Send full state to the joining guest
        await Clients.Caller.SendAsync("StateSync", snapshot);

        // Notify everyone of the updated count
        await Clients.All.SendAsync("GuestJoined", new
        {
            count = raffle.ConnectedCount(),
            guestId = guest.Id.ToString(),
            displayName = guest.DisplayName,
            isNew
        });

        // Update admin guest list
        await Clients.Group(AdminGroup).SendAsync("AdminGuestUpdate", new
        {
            guests = raffle.GetGuestDtos(),
            eligibleCount = raffle.EligibleCount(),
            count = raffle.ConnectedCount()
        });
    }

    // ── Admin auth ───────────────────────────────────────────────────────────

    public async Task AdminLogin(string password)
    {
        var expected = config["Raffle:AdminPassword"] ?? "raffle2024";
        if (password != expected)
        {
            await Clients.Caller.SendAsync("AdminLoginFailed");
            return;
        }

        await Groups.AddToGroupAsync(Context.ConnectionId, AdminGroup);
        var snapshot = raffle.GetAdminSnapshot();
        await Clients.Caller.SendAsync("AdminLoginSuccess", snapshot);
    }

    // ── Admin actions ────────────────────────────────────────────────────────

    public async Task AdminDrawWinner()
    {
        var winner = raffle.DrawWinner();
        if (winner == null)
        {
            await Clients.Caller.SendAsync("Error", "No eligible guests to draw from.");
            return;
        }

        var prizes = raffle.GetPrizeDtos();
        await Clients.All.SendAsync("WinnerAnnounced", new
        {
            winnerId = winner.Id.ToString(),
            winnerName = winner.DisplayName,
            prizeName = prizes.FirstOrDefault(p => p.IsUsed && p.Name != null)?.Name
                        ?? "the prize"
        });

        await Clients.Group(AdminGroup).SendAsync("AdminGuestUpdate", new
        {
            guests = raffle.GetGuestDtos(),
            eligibleCount = raffle.EligibleCount(),
            count = raffle.ConnectedCount()
        });
        await Clients.Group(AdminGroup).SendAsync("PrizeListUpdated", raffle.GetPrizeDtos());
    }

    public async Task AdminStartNewRound(string prizeId)
    {
        var prize = raffle.StartNewRound(prizeId);
        if (prize == null)
        {
            await Clients.Caller.SendAsync("Error", "Prize not found.");
            return;
        }

        await Clients.All.SendAsync("RoundStarted", new
        {
            prizeId = prize.Id.ToString(),
            prizeName = prize.Name
        });

        await Clients.Group(AdminGroup).SendAsync("PrizeListUpdated", raffle.GetPrizeDtos());
    }

    public async Task AdminCompleteReset()
    {
        raffle.CompleteReset();
        await Clients.All.SendAsync("GameReset");
        await Clients.Group(AdminGroup).SendAsync("AdminGuestUpdate", new
        {
            guests = raffle.GetGuestDtos(),
            eligibleCount = raffle.EligibleCount(),
            count = raffle.ConnectedCount()
        });
        await Clients.Group(AdminGroup).SendAsync("PrizeListUpdated", raffle.GetPrizeDtos());
    }

    public async Task AdminAddPrize(string name)
    {
        if (string.IsNullOrWhiteSpace(name) || name.Length > 100)
        {
            await Clients.Caller.SendAsync("Error", "Invalid prize name.");
            return;
        }

        raffle.AddPrize(name);
        await Clients.Group(AdminGroup).SendAsync("PrizeListUpdated", raffle.GetPrizeDtos());
    }

    public async Task AdminDeletePrize(string prizeId)
    {
        raffle.DeletePrize(prizeId);
        await Clients.Group(AdminGroup).SendAsync("PrizeListUpdated", raffle.GetPrizeDtos());
    }
}
