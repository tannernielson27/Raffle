using Raffle.Hubs;
using Raffle.Services;

var builder = WebApplication.CreateBuilder(args);

builder.Services.AddSignalR();
builder.Services.AddSingleton<RaffleService>();

var app = builder.Build();

app.UseDefaultFiles();
app.UseStaticFiles();

app.MapHub<RaffleHub>("/hub");

// Admin page served at /admin — guests at / get index.html via DefaultFiles
app.MapGet("/admin", async (HttpContext ctx) =>
{
    var file = Path.Combine(app.Environment.WebRootPath, "admin.html");
    ctx.Response.ContentType = "text/html";
    await ctx.Response.SendFileAsync(file);
});

app.Run();
